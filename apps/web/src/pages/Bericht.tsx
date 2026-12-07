import { useState } from "react";
import { CheckCircle2, Circle, Printer } from "lucide-react";
import type { RundenErgebnis } from "@planspiel/core";
import { UrsachenTabelle } from "@/components/spiel/Auswertung";
import { KriterienListe } from "@/components/spiel/Kriterien";
import { Loesung } from "@/components/spiel/Loesung";
import { FormatText } from "@/components/ui/Formatierung";
import { Auswahl, Button, Leer, Seitentitel } from "@/components/ui";
import { formatiere, ressource, zahl } from "@/lib/kennzahl";
import { useKurs } from "./kontext";

/**
 * Druckfertige Zusammenfassung des Kurses. Teilnehmende sehen ihre eigene Gruppe,
 * die Spielleitung alle Gruppen oder eine. "Drucken" öffnet den Druckdialog des Browsers,
 * dort kann man auch "Als PDF speichern" wählen.
 */
export function Bericht() {
  const { daten: d, spiel, erg, vorschau } = useKurs();
  const leitung = d.ich.rolle === "leitung";
  const [auswahl, setAuswahl] = useState(leitung ? "alle" : d.ich.gruppeId ?? "");
  const [mitBegruendung, setMitBegruendung] = useState(true);
  const [mitLoesung, setMitLoesung] = useState(true);
  const [art, setArt] = useState<"bericht" | "loesungen">("bericht");
  if (!d.gruppen.length) return <Leer titel="Noch kein Bericht" text="Sobald es Gruppen gibt, könnt ihr hier einen Bericht ausdrucken." />;

  const gruppen = leitung
    ? d.gruppen.filter((g) => auswahl === "alle" || g.id === auswahl).sort((a, b) => a.name.localeCompare(b.name))
    : d.gruppen.filter((g) => g.id === d.ich.gruppeId);
  const stand = erg.bisRunde < 0 ? "Stand zu Spielbeginn" : `Stand nach Runde ${erg.bisRunde}: ${spiel.runden[erg.bisRunde].titel}`;
  const heute = new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  const budget = spiel.ressourcen.find((r) => r.uebertrag);
  const spalten = spiel.kennzahlen.filter((k) => k.inTabelle);
  const jetzt = (gid: string) => {
    const v = erg.gruppen.find((x) => x.gruppeId === gid);
    return v ? (erg.bisRunde >= 0 ? v.verlauf[erg.bisRunde] : v.start) : undefined;
  };
  const reihen = [...d.gruppen].sort((a, b) => (jetzt(b.id)?.gesamtwert ?? 0) - (jetzt(a.id)?.gesamtwert ?? 0));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 print:hidden">
        <Seitentitel titel="Bericht" unter="Zusammenfassung zum Ausdrucken oder als PDF speichern" />
        <div className="flex flex-wrap items-center gap-3 rounded-karte bg-grau-flaeche p-4">
          <Auswahl aria-label="Was exportieren" value={art} onChange={(e) => setArt(e.target.value as typeof art)} className="w-56">
            <option value="bericht">Ganzer Bericht</option>
            <option value="loesungen">Nur Musterlösungen</option>
          </Auswahl>
          {leitung && art === "bericht" && (
            <Auswahl aria-label="Welche Gruppen" value={auswahl} onChange={(e) => setAuswahl(e.target.value)} className="w-56">
              <option value="alle">Alle Gruppen</option>
              {d.gruppen.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </Auswahl>
          )}
          {art === "bericht" && <>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={mitBegruendung} onChange={(e) => setMitBegruendung(e.target.checked)} className="h-4 w-4 accent-navy" />
            Begründungen mitdrucken
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={mitLoesung} onChange={(e) => setMitLoesung(e.target.checked)} className="h-4 w-4 accent-navy" />
            Musterlösungen mitdrucken
          </label>
          </>}
          <Button className="ml-auto" onClick={() => window.print()}><Printer />Drucken oder als PDF speichern</Button>
        </div>
        <p className="text-sm text-grau">Im Druckdialog bei „Ziel“ bzw. „Drucker“ die Option <span className="font-bold">Als PDF speichern</span> wählen, um eine Datei zu bekommen.</p>
      </div>

      {art === "loesungen" ? <NurLoesungen /> : <article className="bericht rounded-karte border border-grau-linie bg-white p-6 text-sm text-tinte sm:p-8 print:rounded-none print:border-0 print:p-0">
        <header className="border-b-2 border-navy pb-3">
          <div className="text-xs font-bold uppercase tracking-wider text-navy">Planspiel {spiel.name} · {spiel.thema}</div>
          <h1 className="mt-1 text-2xl font-extrabold">{leitung ? d.kurs.name : `${gruppen[0]?.name ?? ""} · ${d.kurs.name}`}</h1>
          <div className="mt-1 text-grau-text">{stand}{vorschau && leitung ? " (mit laufender Runde)" : ""} · erstellt am {heute}</div>
        </header>

        <section className="mt-5 break-inside-avoid">
          <h2 className="text-base font-extrabold">Gemeinsames Ziel: {erg.ziel.erreicht ? "erreicht" : "noch offen"}</h2>
          <ul className="mt-2 flex flex-col gap-1">
            {erg.ziel.bedingungen.map((b) => (
              <li key={b.id} className="flex items-center gap-2">
                {b.erfuellt ? <CheckCircle2 className="h-4 w-4 text-gut" aria-label="erfüllt" /> : <Circle className="h-4 w-4 text-grau" aria-label="offen" />}
                {b.text}{b.detail && <span className="text-grau">({b.detail})</span>}
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-5 break-inside-avoid">
          <h2 className="text-base font-extrabold">Vergleich aller {spiel.begriffe.akteure}</h2>
          <table className="mt-2 w-full border-collapse">
            <thead>
              <tr className="border-b-2 border-tinte text-left">
                <th className="py-1.5 pr-2">{spiel.begriffe.akteur}</th>
                <th className="py-1.5 pr-2 text-right">{spiel.begriffe.gesamtwert}</th>
                {spalten.map((k) => <th key={k.id} className="py-1.5 pr-2 text-right">{k.name}</th>)}
                {budget && <th className="py-1.5 text-right">{budget.name}</th>}
              </tr>
            </thead>
            <tbody>
              {reihen.map((g) => {
                const w = jetzt(g.id);
                const a = spiel.akteure.find((x) => x.id === g.akteur);
                if (!w) return null;
                return (
                  <tr key={g.id} className={g.id === d.ich.gruppeId ? "border-b border-grau-linie bg-hell-aktiv" : "border-b border-grau-linie"}>
                    <td className="py-1.5 pr-2"><span className="font-bold">{g.name}</span> <span className="text-grau">· {a?.kurz ?? a?.name}</span></td>
                    <td className="py-1.5 pr-2 text-right font-bold tabular-nums">{zahl(w.gesamtwert)}</td>
                    {spalten.map((k) => <td key={k.id} className="py-1.5 pr-2 text-right tabular-nums">{formatiere(k, w.werte[k.id])}</td>)}
                    {budget && <td className="py-1.5 text-right tabular-nums">{ressource(budget, w.ressourcen[budget.id]?.rest ?? 0)}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        {gruppen.map((g) => <GruppenBericht key={g.id} gruppeId={g.id} mitBegruendung={mitBegruendung} mitLoesung={mitLoesung} neueSeite={leitung} />)}
      </article>}
    </div>
  );
}

function GruppenBericht({ gruppeId, mitBegruendung, mitLoesung, neueSeite }: { gruppeId: string; mitBegruendung: boolean; mitLoesung: boolean; neueSeite: boolean }) {
  const { daten: d, spiel, erg } = useKurs();
  const g = d.gruppen.find((x) => x.id === gruppeId)!;
  const a = spiel.akteure.find((x) => x.id === g.akteur);
  const v = erg.gruppen.find((x) => x.gruppeId === gruppeId);
  const mitglieder = d.mitglieder.filter((m) => m.gruppeId === gruppeId).map((m) => m.name).sort((x, y) => x.localeCompare(y));
  const budget = spiel.ressourcen.find((r) => r.uebertrag);
  const spalten = spiel.kennzahlen.filter((k) => k.inTabelle);
  if (!v) return null;
  const zeilen: { label: string; w: RundenErgebnis }[] = [
    { label: "Start", w: v.start },
    ...v.verlauf.slice(0, erg.bisRunde + 1).map((w, i) => ({ label: `Runde ${i}`, w })),
  ];
  const stellen = (w: RundenErgebnis) => w.werte.fte !== undefined && w.werte.soll !== undefined ? `${zahl(w.werte.fte, Number.isInteger(w.werte.fte) ? 0 : 1)} / ${zahl(w.werte.soll, 0)}` : null;

  return (
    <section className={neueSeite ? "mt-8 print:mt-0 print:break-before-page" : "mt-8"}>
      <div className="flex items-center gap-3 border-b-2 border-navy pb-2">
        <span className="h-8 w-1.5 rounded" style={{ background: a?.farbe }} />
        <div>
          <h2 className="text-xl font-extrabold">{g.name} · {a?.name}</h2>
          <div className="text-grau-text">{mitglieder.length ? mitglieder.join(", ") : "Noch keine Mitglieder"}</div>
        </div>
      </div>

      <h3 className="mt-4 font-extrabold">Verlauf</h3>
      <table className="mt-2 w-full border-collapse break-inside-avoid">
        <thead>
          <tr className="border-b-2 border-tinte text-left">
            <th className="py-1.5 pr-2" />
            <th className="py-1.5 pr-2 text-right">{spiel.begriffe.gesamtwert}</th>
            {zeilen.some((z) => stellen(z.w)) && <th className="py-1.5 pr-2 text-right">Stellen / Soll</th>}
            {spalten.map((k) => <th key={k.id} className="py-1.5 pr-2 text-right">{k.name}</th>)}
            {budget && <th className="py-1.5 pr-2 text-right">{budget.name} übrig</th>}
            <th className="py-1.5 text-right">Punkte</th>
          </tr>
        </thead>
        <tbody>
          {zeilen.map((z, i) => {
            const b = i > 0 ? d.bewertungen.find((x) => x.gruppeId === gruppeId && x.runde === i - 1) : undefined;
            return (
              <tr key={z.label} className="border-b border-grau-linie">
                <td className="py-1.5 pr-2 font-bold">{z.label}</td>
                <td className="py-1.5 pr-2 text-right font-bold tabular-nums">{zahl(z.w.gesamtwert)}</td>
                {zeilen.some((y) => stellen(y.w)) && <td className="py-1.5 pr-2 text-right tabular-nums">{stellen(z.w) ?? "–"}</td>}
                {spalten.map((k) => <td key={k.id} className="py-1.5 pr-2 text-right tabular-nums">{formatiere(k, z.w.werte[k.id])}</td>)}
                {budget && <td className="py-1.5 pr-2 text-right tabular-nums">{i === 0 ? "–" : ressource(budget, z.w.ressourcen[budget.id]?.rest ?? 0)}</td>}
                <td className="py-1.5 text-right tabular-nums">{b ? b.punkte : "–"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {erg.bisRunde < 0 && <p className="mt-4 text-grau">Noch keine Runde ausgewertet.</p>}
      {Array.from({ length: erg.bisRunde + 1 }, (_, nr) => {
        const rd = spiel.runden[nr];
        const ab = d.abgaben.find((x) => x.gruppeId === gruppeId && x.runde === nr);
        const b = d.bewertungen.find((x) => x.gruppeId === gruppeId && x.runde === nr);
        const o = rd.optionen.find((x) => x.key === ab?.entscheidung.option);
        const zusatz = (ab?.entscheidung.zusatz ?? []).map((k) => spiel.zusatz.find((z) => z.key === k)?.label).filter(Boolean);
        const w = spiel.zufall.find((z) => z.wurf === b?.wurf);
        return (
          <div key={nr} className="mt-6">
            <div className="break-inside-avoid">
              <h3 className="border-b border-grau-linie pb-1 text-base font-extrabold">Runde {nr} · {rd.titel}</h3>
              <dl className="mt-2 grid grid-cols-[9rem_1fr] gap-x-3 gap-y-1.5">
                <dt className="font-bold">Auftrag</dt><dd>{rd.auftrag}</dd>
                <dt className="font-bold">Entscheidung</dt>
                <dd>{o ? `${o.key} · ${o.label}` : rd.optionen.length ? "Keine Option gewählt" : "Analyse-Runde ohne Optionen"}</dd>
                {!!zusatz.length && <><dt className="font-bold">Zusatzmaßnahmen</dt><dd>{zusatz.join(", ")}</dd></>}
                <dt className="font-bold">Würfel</dt><dd>{w ? `${w.wurf} · ${w.label}: ${w.text}` : "–"}</dd>
                <dt className="font-bold">Punkte</dt><dd>{b ? `${b.punkte} von ${rd.maxPunkte}` : "–"}</dd>
                {b && !!rd.kriterien?.length && <><dt className="font-bold">Kriterien</dt><dd><KriterienListe kriterien={rd.kriterien} erfuellt={b.kriterien} /></dd></>}
                {b?.kommentar && <><dt className="font-bold">Rückmeldung</dt><dd>„{b.kommentar}“</dd></>}
              </dl>
            </div>
            {mitBegruendung && ab?.begruendung && (
              <div className="mt-2">
                <div className="font-bold">Begründung</div>
                <FormatText text={ab.begruendung} className="mt-1 rounded-lg bg-grau-flaeche p-3 print:border-l-2 print:border-grau-linie print:bg-transparent print:py-0 print:pl-3 print:pr-0" />
              </div>
            )}
            <div className="mt-3 break-inside-avoid">
              <div className="mb-1 font-bold">Was hat sich verändert?</div>
              <UrsachenTabelle paket={spiel} ergebnis={v.verlauf[nr]} />
            </div>
            {mitLoesung && <div className="mt-3"><Loesung runde={rd} gewaehlt={ab?.entscheidung.option ?? undefined} druck /></div>}
          </div>
        );
      })}
    </section>
  );
}

/** Nur die Musterlösungen der ausgewerteten Runden, als Lernzettel. Teilnehmende sehen ihre eigene Wahl markiert. */
function NurLoesungen() {
  const { daten: d, spiel, erg } = useKurs();
  const leitung = d.ich.rolle === "leitung";
  const gruppe = d.gruppen.find((g) => g.id === d.ich.gruppeId);
  const heute = new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  const runden = Array.from({ length: erg.bisRunde + 1 }, (_, nr) => nr);
  return (
    <article className="rounded-karte border border-grau-linie bg-white p-6 text-sm text-tinte sm:p-8 print:rounded-none print:border-0 print:p-0">
      <header className="border-b-2 border-navy pb-3">
        <div className="text-xs font-bold uppercase tracking-wider text-navy">Planspiel {spiel.name} · {spiel.thema}</div>
        <h1 className="mt-1 text-2xl font-extrabold">Musterlösungen{gruppe && !leitung ? ` · ${gruppe.name}` : ""}</h1>
        <div className="mt-1 text-grau-text">{d.kurs.name} · {erg.bisRunde > 0 ? `Runde 0 bis ${erg.bisRunde}` : "Runde 0"} · erstellt am {heute}</div>
      </header>
      {!runden.length && <p className="mt-5 text-grau">Noch keine Runde ausgewertet. Musterlösungen gibt es ab der ersten Auswertung.</p>}
      {runden.map((nr) => {
        const rd = spiel.runden[nr];
        const ab = gruppe ? d.abgaben.find((x) => x.gruppeId === gruppe.id && x.runde === nr) : undefined;
        return (
          <section key={nr} className="mt-6 break-inside-avoid-page">
            <h2 className="border-b border-grau-linie pb-1 text-lg font-extrabold">Runde {nr} · {rd.titel}</h2>
            <p className="mt-2"><span className="font-bold">Auftrag: </span>{rd.auftrag}</p>
            {!!rd.kriterien?.length && (
              <div className="mt-2">
                <div className="font-bold">Darauf kam es an</div>
                <ul className="mt-1 list-disc pl-5">{rd.kriterien.map((k, i) => <li key={i}>{k}</li>)}</ul>
              </div>
            )}
            <div className="mt-3"><Loesung runde={rd} gewaehlt={leitung ? undefined : ab?.entscheidung.option ?? undefined} druck /></div>
          </section>
        );
      })}
    </article>
  );
}
