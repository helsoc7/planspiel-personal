#!/bin/sh
# Sichert die Datenbank einmal pro Nacht (gegen 3 Uhr UTC, also 4 Uhr deutscher Winterzeit) nach /backups (BACKUP_DIR)
# und löscht Sicherungen, die älter als BACKUP_TAGE sind. Läuft im Dienst "backup".
#
# Externe Kopie (empfohlen): Ist BACKUP_S3_BUCKET gesetzt, wird jede Sicherung zusätzlich mit rclone
# in einen S3-Speicher hochgeladen (z. B. Cloudflare R2, Backblaze B2, Hetzner Object Storage).
# Ist BACKUP_PASSWORT gesetzt, wird die externe Kopie vorher mit AES-256 verschlüsselt.
# Externe Kopien, die älter als BACKUP_TAGE_EXTERN sind, werden dort gelöscht.
set -u
TAGE="${BACKUP_TAGE:-14}"
TAGE_EXTERN="${BACKUP_TAGE_EXTERN:-60}"
ZIEL="${BACKUP_DIR:-/backups}"
BUCKET="${BACKUP_S3_BUCKET:-}"
EXTERN="extern:${BUCKET}/${BACKUP_S3_ORDNER:-planspiel}"

log() { echo "$(date '+%F %T') $*"; }

extern_bereit() {
  [ -n "$BUCKET" ] || return 1
  command -v rclone >/dev/null 2>&1 && command -v openssl >/dev/null 2>&1 && return 0
  # Das Postgres-Image bringt rclone und openssl nicht mit: einmal nachinstallieren
  apk add --no-cache rclone openssl >/dev/null 2>&1 || { log "FEHLER: rclone konnte nicht installiert werden, externe Kopie übersprungen" >&2; return 1; }
}

extern_kopieren() {
  datei="$1"
  if ! extern_bereit; then
    [ -z "$BUCKET" ] && log "Hinweis: Keine externe Kopie eingerichtet (BACKUP_S3_BUCKET leer). Die Sicherung liegt nur auf diesem Server."
    return
  fi
  hochladen="$datei"
  if [ -n "${BACKUP_PASSWORT:-}" ]; then
    hochladen="$datei.enc"
    if ! openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSWORT -in "$datei" -out "$hochladen"; then
      rm -f "$hochladen"; log "FEHLER: Verschlüsselung fehlgeschlagen, externe Kopie übersprungen" >&2; return
    fi
  fi
  if rclone copyto --s3-no-check-bucket --retries 2 --low-level-retries 3 --contimeout 15s --timeout 2m "$hochladen" "$EXTERN/$(basename "$hochladen")" 2>/tmp/rclone.log; then
    log "Externe Kopie hochgeladen: $(basename "$hochladen") nach $EXTERN"
    rclone delete --s3-no-check-bucket --min-age "${TAGE_EXTERN}d" --include 'planspiel-*' "$EXTERN" 2>/dev/null
  else
    log "FEHLER: Externe Kopie fehlgeschlagen: $(tail -n 3 /tmp/rclone.log | tr '\n' ' ')" >&2
  fi
  [ "$hochladen" != "$datei" ] && rm -f "$hochladen"
}

sichern() {
  datei="$ZIEL/planspiel-$(date +%Y-%m-%d_%H%M).sql.gz"
  # Erst vollständig sichern, dann packen: so fällt ein Fehler von pg_dump auf
  if pg_dump --no-owner --clean --if-exists > "$datei.sql.tmp" && gzip -c "$datei.sql.tmp" > "$datei.tmp"; then
    rm -f "$datei.sql.tmp"
    mv "$datei.tmp" "$datei"
    log "Sicherung erstellt: $(basename "$datei") ($(du -h "$datei" | cut -f1))"
    extern_kopieren "$datei"
  else
    rm -f "$datei.tmp" "$datei.sql.tmp"
    log "FEHLER: Sicherung fehlgeschlagen" >&2
  fi
  find "$ZIEL" -name 'planspiel-*.sql.gz' -mtime +"$TAGE" -delete
}

# Direkt beim Start einmal sichern, danach jede Nacht.
# Sofort eine Sicherung auslösen: docker compose -f docker-compose.prod.yml restart backup
sichern
while true; do
  jetzt=$(date +%s)
  ziel=$(date -d "$(date +%Y-%m-%d) 03:00" +%s 2>/dev/null || echo $((jetzt + 86400)))
  [ "$ziel" -le "$jetzt" ] && ziel=$((ziel + 86400))
  sleep $((ziel - jetzt))
  sichern
done
