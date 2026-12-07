# Planspiel auf einem eigenen Server

Schritt für Schritt vom leeren VPS bis zur laufenden App mit HTTPS. Geschrieben für einen
one.com Cloud Server S mit Ubuntu 24.04, passt aber für jeden Linux-Server mit Root-Zugang
(netcup, IONOS, Hetzner).

Am Ende laufen fünf Container: `db` (PostgreSQL), `api`, `web`, `caddy` (HTTPS) und `backup`
(nächtliche Datenbanksicherung). Nach außen offen sind nur die Ports 80 und 443.

Platzhalter in den Befehlen:

- `SERVER-IP` – die IPv4-Adresse aus der Bestätigung von one.com
- `planspiel.example.de` – deine Adresse für die App

## 1. DNS-Eintrag anlegen

Bei deinem Domain-Anbieter einen **A-Eintrag** anlegen: `planspiel.example.de` → `SERVER-IP`.
Das kann bis zu einer Stunde dauern. Prüfen vom eigenen Rechner:

```bash
dig +short planspiel.example.de     # muss SERVER-IP zeigen
```

Ohne diesen Eintrag bekommt Caddy später kein Zertifikat.

## 2. Erster Login und SSH-Key

one.com schickt das Root-Passwort per E-Mail. Vom eigenen Rechner:

```bash
ssh-copy-id root@SERVER-IP          # einmal mit Passwort, danach per Key
ssh root@SERVER-IP                  # muss jetzt ohne Passwort gehen
```

Erst wenn der Login per Key klappt, den Passwort-Login abschalten (auf dem Server):

```bash
printf 'PasswordAuthentication no\nPermitRootLogin prohibit-password\n' > /etc/ssh/sshd_config.d/10-nur-key.conf
sshd -t && systemctl reload ssh
```

In einem **zweiten** Terminal testen, ob der Login noch geht, bevor du das erste schließt.

## 3. Updates, Firewall und Docker

```bash
apt update && apt -y full-upgrade
apt -y install docker.io docker-compose-v2 git unattended-upgrades ufw
systemctl enable --now docker
dpkg-reconfigure -f noninteractive unattended-upgrades   # Sicherheitsupdates automatisch
timedatectl set-timezone Europe/Berlin

ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable
```

Hinweis: Docker umgeht `ufw` für veröffentlichte Ports. Deshalb veröffentlicht
`docker-compose.prod.yml` nur 80 und 443, alles andere bleibt im internen Docker-Netz.

Falls ein Neustart nötig ist (`/var/run/reboot-required` existiert): `reboot`, dann neu einloggen.

## 4. Code holen

```bash
git clone https://github.com/helsoc7/planspiel-personal.git /opt/planspiel
cd /opt/planspiel
```

Ist das Repository privat, fragt git nach Benutzername und Passwort. Als Passwort dient ein
GitHub-Token mit Leserecht auf dieses eine Repository (GitHub → Settings → Developer settings →
Fine-grained tokens). Alternativ einen Deploy-Key einrichten.

## 5. Einstellungen in der `.env`

```bash
cp .env.example .env
openssl rand -hex 32                 # Ausgabe als JWT_SECRET eintragen
openssl rand -hex 16                 # Ausgabe als POSTGRES_PASSWORT eintragen
nano .env
chmod 600 .env
```

Diese Werte müssen gesetzt sein:

| Variable | Wert |
| --- | --- |
| `DOMAIN` | `planspiel.example.de` |
| `ACME_EMAIL` | deine E-Mail (optional, für Zertifikatshinweise) |
| `JWT_SECRET` | Ausgabe von `openssl rand -hex 32` |
| `POSTGRES_PASSWORT` | Ausgabe von `openssl rand -hex 16` |
| `ADMIN_EMAIL`, `ADMIN_NAME` | dein Admin-Konto |
| `ADMIN_PASSWORT` | mindestens 12 Zeichen, nur fürs erste Anlegen |

`DEMO_DATEN` spielt auf dem Server keine Rolle: Die Produktiv-Konfiguration startet immer ohne
Demokonten. Fehlt `DOMAIN`, `JWT_SECRET` oder `POSTGRES_PASSWORT`, bricht der Start mit einer
klaren Meldung ab.

## 6. Starten

```bash
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps        # alle Dienste "running" bzw. "healthy"
docker compose -f docker-compose.prod.yml logs -f caddy api
```

Der erste Build dauert einige Minuten. In den Logs von `api` steht danach
„Admin-Konto … angelegt“ und „API läuft“, in den Logs von `caddy` „certificate obtained successfully“.

Dann `https://planspiel.example.de` öffnen, mit dem Admin-Konto anmelden und das eigene Passwort
über das Schlüssel-Symbol oben ändern. Danach `ADMIN_PASSWORT` aus der `.env` löschen.

## 7. Updates einspielen

Nachdem du lokal committet und gepusht hast:

```bash
cd /opt/planspiel
git pull
docker compose -f docker-compose.prod.yml up -d --build
docker image prune -f                                # alte Images aufräumen
```

Datenbank-Migrationen laufen beim Start der API automatisch. Laufende Kurse bleiben erhalten.

## 8. Backups

Der Dienst `backup` sichert die Datenbank beim Start und danach jede Nacht gegen 3 Uhr UTC
nach `/opt/planspiel/backups/` und löscht Sicherungen, die älter als `BACKUP_TAGE` (Standard 14) sind.

**Wichtig:** Diese Sicherungen liegen auf demselben Server. Fällt der Server aus, sind sie mit weg.
Deshalb zusätzlich eine externe Kopie einrichten (8.1).

```bash
ls -lh /opt/planspiel/backups/
docker compose -f docker-compose.prod.yml logs backup        # "Sicherung erstellt", "Externe Kopie hochgeladen" oder "FEHLER"
docker compose -f docker-compose.prod.yml restart backup     # sofort eine Sicherung auslösen
```

### 8.1 Externe Kopie in Cloudflare R2 einrichten

R2 ist ein S3-kompatibler Speicher, bis 10 GB kostenlos. Andere S3-Anbieter (Backblaze B2,
Hetzner Object Storage) gehen genauso, dann `BACKUP_S3_ANBIETER` und `BACKUP_S3_ENDPOINT` anpassen.

1. Cloudflare-Dashboard → **R2 Object Storage** → **Create bucket**, Name z. B. `planspiel-backups`.
2. **R2 → Manage API tokens → Create API token**: Berechtigung *Object Read & Write*, nur für diesen Bucket.
   Notieren: *Access Key ID*, *Secret Access Key* und den Endpoint `https://<ACCOUNT-ID>.r2.cloudflarestorage.com`.
3. In der `.env` auf dem Server eintragen:

   ```
   BACKUP_S3_ANBIETER=Cloudflare
   BACKUP_S3_ENDPOINT=https://<ACCOUNT-ID>.r2.cloudflarestorage.com
   BACKUP_S3_REGION=auto
   BACKUP_S3_BUCKET=planspiel-backups
   BACKUP_S3_KEY_ID=<Access Key ID>
   BACKUP_S3_SECRET=<Secret Access Key>
   BACKUP_PASSWORT=<Ausgabe von: openssl rand -hex 24>
   ```

   `BACKUP_PASSWORT` verschlüsselt die externe Kopie. **Im Passwortmanager ablegen**, nicht nur auf dem Server:
   Ohne das Passwort lässt sich die Kopie nicht mehr öffnen.
4. Übernehmen und testen:

   ```bash
   docker compose -f docker-compose.prod.yml up -d backup
   docker compose -f docker-compose.prod.yml logs backup    # "Externe Kopie hochgeladen: planspiel-….sql.gz.enc"
   ```

   Im Cloudflare-Dashboard liegt die Datei danach im Bucket unter `planspiel/`.

Externe Kopien werden nach `BACKUP_TAGE_EXTERN` Tagen (Standard 60) gelöscht.

### 8.2 Wiederherstellen

Aus einer lokalen Sicherung (überschreibt den aktuellen Stand der Datenbank):

```bash
cd /opt/planspiel
docker compose -f docker-compose.prod.yml stop api
gunzip -c backups/planspiel-2026-11-20_0300.sql.gz | docker compose -f docker-compose.prod.yml exec -T db psql -U planspiel -d planspiel
docker compose -f docker-compose.prod.yml start api
```

Aus der externen Kopie, z. B. nach einem Totalausfall auf einem neuen Server (Schritte 1 bis 6 vorher erledigen):

1. Die neueste `.enc`-Datei im Cloudflare-Dashboard herunterladen und auf den Server kopieren:
   `scp planspiel-….sql.gz.enc administrator@SERVER-IP:/opt/planspiel/backups/`
2. Entschlüsseln und einspielen (fragt nach dem `BACKUP_PASSWORT`):

   ```bash
   cd /opt/planspiel
   docker compose -f docker-compose.prod.yml stop api
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in backups/planspiel-….sql.gz.enc \
     | gunzip | docker compose -f docker-compose.prod.yml exec -T db psql -U planspiel -d planspiel
   docker compose -f docker-compose.prod.yml start api
   ```

Die Anmeldungen bleiben dabei gültig, solange `JWT_SECRET` gleich ist. Ist er neu, melden sich alle einmal neu an.

## Wenn etwas nicht klappt

| Problem | Ursache und Lösung |
| --- | --- |
| Browser meldet unsicheres Zertifikat | DNS zeigt noch nicht auf den Server (`dig +short …`). Nach der Korrektur `docker compose -f docker-compose.prod.yml restart caddy`. |
| `api` startet nicht, Log: „JWT_SECRET fehlt oder ist unsicher“ | `JWT_SECRET` in der `.env` setzen (mindestens 32 Zeichen). |
| `api` startet nicht, Log: „password authentication failed“ | `POSTGRES_PASSWORT` wurde nach dem ersten Start geändert. Das Passwort gilt nur beim allerersten Start. Alten Wert wieder eintragen. |
| Seite lädt, aber „Backend nicht erreichbar“ | `docker compose -f docker-compose.prod.yml logs api` ansehen. |
| Build bricht mit „killed“ ab | Zu wenig Speicher. Swap anlegen: `fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile`, dauerhaft mit `echo '/swapfile none swap sw 0 0' >> /etc/fstab`. |
| Admin-Passwort vergessen | `ADMIN_PASSWORT` hilft nicht, es setzt kein bestehendes Passwort zurück. Neues Admin-Konto über eine andere `ADMIN_EMAIL` anlegen lassen oder per SQL ein neues Passwort setzen. |
