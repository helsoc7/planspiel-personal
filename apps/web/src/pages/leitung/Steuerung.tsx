import { useEffect, useState } from "react";
import { Dices, Dice1, Dice2, Dice3, Dice4, Dice5, Dice6, Play, Lock, BarChart3, RotateCcw, Check, Undo2, PencilLine } from "lucide-react";
import { ABGABE_STATUS_LABEL, RUNDEN_STATUS_LABEL, type AbgabeDto, type BewertungDto, type GruppeDto, type RundenStatus } from "@planspiel/core";
import { api } from "@/api/client";
import { Loesung } from "@/components/spiel/Loesung";
import { Ereigniskarte } from "@/components/spiel/Runde";
import { Auswahl, Button, Chip, Eingabe, Hinweis, InfoTipp, Karte, Leer, Seitentitel } from "@/components/ui";
import { FormatText } from "@/components/ui/Formatierung";
import { sichtbareZeichen } from "@planspiel/core";
import { cn } from "@/lib/cn";
import { aktuelleRunde, useKurs } from "../kontext";

export function Steuerung() {
  const { id, daten: d, spiel, neu, gehe } = useKurs();
  const [nr, setNr] = useState(Math.max(0, aktuelleRunde(d)));
  const [fehler, setFehler] = useState("");
  const [laedt, setLaedt] = useState("");
  useEffect(() => setNr(Math.max(0, aktuelleRunde(d))), [d.runden.map((r) => r.status).join()]);

  if (!d.gruppen.length) return <Leer titel="Noch keine Gruppen" text="Lege zuerst Gruppen an und ordne die Teilnehmenden zu."><Button onClick={() => gehe("gruppen")}>Zu den Gruppen</Button></Leer>;

  const st = d.runden.find((r) => r.nr === nr)!.status;
  const rd = spiel.runden[nr];
  const vorigeFertig = d.runden.filter((r) => r.nr < nr).every((r) => r.status === "ausgewertet");
  const abg = (g: GruppeDto) => d.abgaben.find((a) => a.gruppeId === g.id && a.runde === nr);
  const bew = (g: GruppeDto) => d.bewertungen.find((b) => b.gruppeId === g.id && b.runde === nr);
  const anzahl = d.gruppen.filter((g) => { const a = abg(g); return a && a.status !== "entwurf"; }).length;
  const ohneWurf = d.gruppen.filter((g) => bew(g)?.wurf == null).length;
  const ohneAbgaben = !d.abgaben.some((a) => a.runde === nr);
  const naechste = d.runden.find((r) => r.nr === nr + 1);
  const spaeterLaeuft = d.runden.some((r) => r.nr > nr && r.status !== "gesperrt");

  async function tun(key: string, f: () => Promise<unknown>) {
    setLaedt(key); setFehler("");
    try { await f(); await neu(); } catch (e) { setFehler((e as Error).message); } finally { setLaedt(""); }
  }
  const status = (s: RundenStatus, n = nr) => tun(s, () => api.rundeStatus(id, n, s));

  const aktion = (() => {
    if (st === "gesperrt") return vorigeFertig ? <Button onClick={() => status("offen")} laedt={laedt === "offen"}><Play />Runde freigeben</Button> : <span className="text-sm text-grau">Erst die vorige Runde auswerten</span>;
    if (st === "offen") return <>
      {ohneAbgaben && <Button variante="sekundaer" onClick={() => status("gesperrt")} laedt={laedt === "gesperrt"}><Undo2 />Freigabe zurücknehmen</Button>}
      <Button onClick={() => status("geschlossen")} laedt={laedt === "geschlossen"}><Lock />Abgabe schließen</Button>
    </>;
    if (st === "geschlossen") return <>
      <Button variante="sekundaer" onClick={() => status("offen")} laedt={laedt === "offen"}><RotateCcw />Wieder öffnen</Button>
      <span className="inline-flex items-center gap-1">
        <Button variante="sekundaer" onClick={() => tun("wurf", () => api.wuerfeln(id, nr))} laedt={laedt === "wurf"} disabled={!ohneWurf}><Dices />Fehlende würfeln</Button>
        <InfoTipp titel="Fehlende würfeln" text="Würfelt auf einmal für alle Gruppen, die in dieser Runde noch keinen Wurf haben. Was schon gewürfelt ist, bleibt stehen. Einzeln würfeln kannst du unten bei jeder Gruppe." className="text-navy" />
      </span>
      <Button onClick={() => status("ausgewertet")} laedt={laedt === "ausgewertet"}><BarChart3 />Auswerten</Button>
    </>;
    const zuruecknehmen = !spaeterLaeuft && (
      <Button variante="sekundaer" laedt={laedt === "zurueck"}
        onClick={() => window.confirm(`Auswertung von Runde ${nr} zurücknehmen? Die Runde ist dann wieder geschlossen, du kannst Würfel, Punkte und Kommentare ändern und danach neu auswerten. Die Teilnehmenden sehen so lange den Stand davor.`)
          && tun("zurueck", () => api.rundeStatus(id, nr, "geschlossen"))}>
        <PencilLine />Auswertung zurücknehmen
      </Button>
    );
    if (spaeterLaeuft && naechste?.status === "offen")
      return <span className="max-w-xs text-right text-sm text-grau">Zum Korrigieren erst Runde {nr + 1} wieder sperren. Das geht, solange dort noch niemand etwas gespeichert hat.</span>;
    return nr + 1 < d.runden.length
      ? <>{zuruecknehmen}{!spaeterLaeuft && <Button onClick={() => tun("weiter", async () => { await api.rundeStatus(id, nr + 1, "offen"); setNr(nr + 1); })} laedt={laedt === "weiter"}><Play />Runde {nr + 1} freigeben</Button>}</>
      : <>{zuruecknehmen}<span className="self-center text-sm font-bold text-gut">Spiel abgeschlossen</span></>;
  })();

  return (
    <div className="flex flex-col gap-5">
      <Seitentitel titel="Spielsteuerung" rechts={<Chip ton={d.kurs.codeTeilnehmer ? "info" : "warn"} className="text-sm">{d.kurs.codeTeilnehmer ? `Teilnehmer-Code ${d.kurs.codeTeilnehmer}` : "Teilnehmer-Code gesperrt"}</Chip>} />
      <div className="flex flex-wrap gap-1.5" aria-label="Runden">
        {d.runden.map((r) => (
          <button key={r.nr} onClick={() => setNr(r.nr)} aria-current={r.nr === nr}
            className={cn("flex h-10 min-w-10 items-center justify-center rounded-full border px-3 text-sm font-extrabold",
              r.nr === nr ? "border-navy bg-navy text-white" : r.status === "ausgewertet" ? "border-gut/30 bg-gut-flaeche text-gut-text" : r.status === "gesperrt" ? "border-grau-linie bg-white text-grau" : "border-navy bg-hell text-navy")}>
            {r.nr}
          </button>
        ))}
      </div>

      <Karte className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-sm text-grau">Runde {nr}{rd.termin ? ` · ${rd.termin}` : ""}</div>
            <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-extrabold">{rd.titel}</h2><Chip ton={st === "offen" ? "info" : st === "ausgewertet" ? "gut" : "neutral"}>{RUNDEN_STATUS_LABEL[st]}</Chip></div>
          </div>
          <div className="flex flex-wrap gap-2">{aktion}</div>
        </div>
        {st !== "gesperrt" && (
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <span><span className="font-extrabold">{anzahl} von {d.gruppen.length}</span> Gruppen haben abgegeben</span>
            <span><span className="font-extrabold">{d.gruppen.length - ohneWurf} von {d.gruppen.length}</span> gewürfelt</span>
          </div>
        )}
        {fehler && <Hinweis ton="schlecht">{fehler}</Hinweis>}
        <details className="rounded-lg bg-white p-3"><summary className="cursor-pointer text-sm font-bold text-navy">Ereigniskarte anzeigen</summary><div className="mt-3"><Ereigniskarte runde={rd} akteure={spiel.akteure} /></div></details>
        {rd.loesung && <details className="rounded-lg bg-white p-3"><summary className="cursor-pointer text-sm font-bold text-navy">Musterlösung und Erwartungshorizont</summary>
          <p className="mt-2 text-sm text-grau-text"><span className="font-bold">Bewertung: </span>{rd.bewertung}</p>
          <div className="mt-3"><Loesung runde={rd} /></div>
          <p className="mt-2 text-xs text-grau">Teilnehmende sehen das erst, wenn die Runde ausgewertet ist.</p></details>}
      </Karte>

      {st !== "gesperrt" && <Bewertungsuebersicht nr={nr} />}

      <div className="flex flex-col gap-3">
        {d.gruppen.map((g) => <GruppenZeile key={`${g.id}-${nr}`} g={g} nr={nr} abgabe={abg(g)} bewertung={bew(g)} gesperrt={st === "gesperrt"} ausgewertet={st === "ausgewertet"} />)}
      </div>
    </div>
  );
}

function GruppenZeile({ g, nr, abgabe, bewertung, gesperrt, ausgewertet }: { g: GruppeDto; nr: number; abgabe?: AbgabeDto; bewertung?: BewertungDto; gesperrt: boolean; ausgewertet: boolean }) {
  const { id, daten: d, spiel, neu } = useKurs();
  const rd = spiel.runden[nr];
  const a = spiel.akteure.find((x) => x.id === g.akteur)!;
  const [wurf, setWurf] = useState(bewertung?.wurf ?? null);
  const [punkte, setPunkte] = useState(bewertung?.punkte ?? 0);
  const [kommentar, setKommentar] = useState(bewertung?.kommentar ?? "");
  const [kriterien, setKriterien] = useState<number[]>(bewertung?.kriterien ?? []);
  const mitKriterien = !!rd.kriterien?.length;
  const [gespeichert, setGespeichert] = useState(false);
  const [fehler, setFehler] = useState("");
  useEffect(() => { setWurf(bewertung?.wurf ?? null); setPunkte(bewertung?.punkte ?? 0); setKommentar(bewertung?.kommentar ?? ""); setKriterien(bewertung?.kriterien ?? []); },
    [bewertung?.wurf, bewertung?.punkte, bewertung?.kommentar, bewertung?.kriterien?.join()]);

  const o = rd.optionen.find((x) => x.key === abgabe?.entscheidung.option);
  const karte = spiel.zufall.find((z) => z.wurf === wurf);
  const mitglieder = d.mitglieder.filter((m) => m.gruppeId === g.id).map((m) => m.name).join(", ");

  async function speichern(neuWurf = wurf, neuPunkte = punkte, neuKriterien = kriterien) {
    setFehler("");
    try {
      await api.bewerten(id, nr, g.id, { wurf: neuWurf, punkte: neuPunkte, kommentar, kriterien: neuKriterien });
      setGespeichert(true); setTimeout(() => setGespeichert(false), 1500);
      await neu();
    } catch (e) { setFehler((e as Error).message); }
  }
  // Jedes erfüllte Kriterium ist ein Punkt
  const kriteriumUmschalten = (i: number) => {
    const neu = kriterien.includes(i) ? kriterien.filter((x) => x !== i) : [...kriterien, i].sort((x, y) => x - y);
    const p = Math.min(neu.length, rd.maxPunkte);
    setKriterien(neu); setPunkte(p); speichern(wurf, p, neu);
  };
  const abgabeStatus = async (s: "freigegeben" | "zurueckgegeben") => { if (abgabe) { await api.abgabeStatus(id, abgabe.id, s); await neu(); } };

  return (
    <Karte weiss className="p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="h-9 w-1 rounded" style={{ background: a.farbe }} />
        <div className="min-w-0 flex-1">
          <div className="font-extrabold">{g.name} <span className="font-normal text-grau">· {a.kurz}</span></div>
          <div className="truncate text-xs text-grau">{mitglieder || "Noch niemand zugeordnet"}</div>
        </div>
        <Chip ton={!abgabe ? "neutral" : abgabe.status === "entwurf" ? "warn" : abgabe.status === "zurueckgegeben" ? "schlecht" : "gut"}>
          {abgabe ? ABGABE_STATUS_LABEL[abgabe.status] : "Keine Abgabe"}
        </Chip>
      </div>
      {!gesperrt && (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_380px]">
          <div className="flex flex-col gap-2 text-sm">
            {rd.optionen.length > 0 && <div><span className="font-bold">Entscheidung: </span>{o ? `${o.key} · ${o.label}` : "–"}</div>}
            {o && "hinweis" in o && !!o.hinweis && <div className="rounded-lg bg-hell-aktiv px-3 py-2 text-grau-text"><span className="font-bold">Hinweis: </span>{String(o.hinweis)}</div>}
            {!!abgabe?.entscheidung.zusatz.length && <div><span className="font-bold">Zusatz: </span>{abgabe.entscheidung.zusatz.map((k) => {
              const z = spiel.zusatz.find((x) => x.key === k); const p = abgabe.entscheidung.partner?.[k];
              return `${z?.label ?? k}${p ? ` (mit ${d.gruppen.find((x) => x.id === p)?.name})` : ""}`;
            }).join(", ")}</div>}
            {abgabe?.begruendung?.trim()
              ? <div className="rounded-lg border border-grau-linie">
                  <div className="flex items-center justify-between border-b border-grau-linie bg-grau-flaeche px-3 py-1.5 text-xs text-grau-text">
                    <span className="font-bold">Begründung</span><span className="tabular-nums">{sichtbareZeichen(abgabe.begruendung).toLocaleString("de-DE")} Zeichen</span>
                  </div>
                  <FormatText text={abgabe.begruendung} className="max-h-96 overflow-y-auto px-4 py-3 text-[15px]" />
                </div>
              : <div className="text-grau">Noch keine Begründung</div>}
            {abgabe && abgabe.status === "abgegeben" && !ausgewertet && (
              <div className="flex gap-2">
                <Button klein onClick={() => abgabeStatus("freigegeben")}><Check />Freigeben</Button>
                <Button klein variante="sekundaer" onClick={() => abgabeStatus("zurueckgegeben")}><Undo2 />Zurückgeben</Button>
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2 rounded-lg bg-grau-flaeche p-3">
            <div className="grid grid-cols-[1fr_120px] gap-2">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1">
                  <label htmlFor={`w-${g.id}`} className="text-xs font-bold text-grau-text">Würfel</label>
                  <InfoTipp titel="Würfel" breit className="text-grau-text" text={<WuerfelLegende zufall={spiel.zufall} />} />
                </div>
                <div className="flex gap-2">
                  <WuerfelKnopf wurf={wurf} seiten={spiel.zufall.map((z) => z.wurf)} gruppe={g.name} gesperrt={ausgewertet}
                    gewuerfelt={(w) => { setWurf(w); speichern(w, punkte); }} />
                  <Auswahl id={`w-${g.id}`} value={wurf ?? ""} disabled={ausgewertet} className="min-w-0 flex-1" onChange={(e) => { const w = e.target.value ? +e.target.value : null; setWurf(w); speichern(w, punkte); }}>
                    <option value="">–</option>
                    {spiel.zufall.map((z) => <option key={z.wurf} value={z.wurf}>{z.wurf} · {z.label}</option>)}
                  </Auswahl>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={`p-${g.id}`} className="text-xs font-bold text-grau-text">Punkte</label>
                {mitKriterien
                  ? <div id={`p-${g.id}`} className="flex min-h-11 items-center rounded-lg border border-grau-rahmen bg-white px-3 font-extrabold tabular-nums">{punkte} von {rd.maxPunkte}</div>
                  : <Auswahl id={`p-${g.id}`} value={punkte} disabled={ausgewertet} onChange={(e) => { setPunkte(+e.target.value); speichern(wurf, +e.target.value); }}>
                      {Array.from({ length: rd.maxPunkte + 1 }, (_, i) => <option key={i} value={i}>{i} von {rd.maxPunkte}</option>)}
                    </Auswahl>}
              </div>
            </div>
            {mitKriterien && (
              <fieldset className="rounded-md bg-white px-3 py-2">
                <legend className="sr-only">Bewertungskriterien {g.name}</legend>
                <div className="mb-1 text-xs font-bold text-grau-text">Kriterien abhaken, jedes gibt einen Punkt</div>
                {rd.kriterien!.map((k, i) => (
                  <label key={i} className={cn("flex min-h-9 cursor-pointer items-start gap-2 py-1 text-sm", ausgewertet && "cursor-default")}>
                    <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-navy" checked={kriterien.includes(i)} disabled={ausgewertet} onChange={() => kriteriumUmschalten(i)} />
                    <span>{k}</span>
                  </label>
                ))}
              </fieldset>
            )}
            {karte && <p className="rounded-md bg-white px-2.5 py-1.5 text-xs text-grau-text"><span className="font-bold text-tinte">{karte.wurf} · {karte.label}: </span>{karte.text}</p>}
            <label htmlFor={`k-${g.id}`} className="text-xs font-bold text-grau-text">Kommentar für die Gruppe</label>
            <Eingabe id={`k-${g.id}`} value={kommentar} disabled={ausgewertet} onChange={(e) => setKommentar(e.target.value)} onBlur={() => kommentar !== (bewertung?.kommentar ?? "") && speichern()} />
            <div className="h-4 text-xs">{gespeichert ? <span className="font-bold text-gut">Gespeichert</span> : fehler && <span className="font-bold text-schlecht">{fehler}</span>}</div>
          </div>
        </div>
      )}
    </Karte>
  );
}

const AUGEN = [Dice1, Dice2, Dice3, Dice4, Dice5, Dice6];
const zufallszahl = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;

/** Würfelt im Browser mit kurzer Animation. Ergebnis wird wie eine Auswahl im Feld gespeichert. */
function WuerfelKnopf({ wurf, seiten, gruppe, gesperrt, gewuerfelt }: { wurf: number | null; seiten: number[]; gruppe: string; gesperrt: boolean; gewuerfelt: (w: number) => void }) {
  const [anzeige, setAnzeige] = useState<number | null>(null);
  const rollt = anzeige !== null;
  const zahl = anzeige ?? wurf;
  const Auge = zahl !== null && zahl >= 1 && zahl <= 6 ? AUGEN[zahl - 1] : null;
  function wuerfeln() {
    if (wurf !== null && !window.confirm(`${gruppe} hat schon eine ${wurf}. Neu würfeln?`)) return;
    const ergebnis = seiten[zufallszahl(seiten.length)];
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { gewuerfelt(ergebnis); return; }
    let schritte = 0;
    const takt = window.setInterval(() => {
      schritte += 1;
      if (schritte < 10) { setAnzeige(seiten[zufallszahl(seiten.length)]); return; }
      window.clearInterval(takt);
      setAnzeige(null);
      gewuerfelt(ergebnis);
    }, 80);
  }
  return (
    <button type="button" onClick={wuerfeln} disabled={gesperrt || rollt} aria-label={wurf === null ? `Für ${gruppe} würfeln` : `Für ${gruppe} neu würfeln`} title={wurf === null ? "Würfeln" : "Neu würfeln"}
      className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border bg-white text-navy transition-colors disabled:cursor-not-allowed disabled:opacity-50 enabled:hover:bg-hell",
        wurf === null && !rollt ? "border-navy" : "border-grau-rahmen")}>
      {Auge ? <Auge className={cn("h-7 w-7", rollt && "animate-bounce")} strokeWidth={1.75} /> : zahl !== null ? <span className="font-extrabold">{zahl}</span> : <Dices className="h-6 w-6" />}
    </button>
  );
}

function WuerfelLegende({ zufall }: { zufall: { wurf: number; label: string; text: string }[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p>Pro Runde würfelt jede Gruppe einmal. Das Ereignis trifft nur diese Gruppe und wird bei der Auswertung eingerechnet. Mit einem echten Würfel geht es auch: Zahl einfach im Feld auswählen.</p>
      <ul className="flex flex-col gap-1">
        {zufall.map((z) => <li key={z.wurf}><span className="font-extrabold">{z.wurf} · {z.label}:</span> {z.text}</li>)}
      </ul>
    </div>
  );
}

/** Kompakte Übersicht der Runde: wer hat was entschieden, welche Kriterien erfüllt, Punkte und Würfel. */
function Bewertungsuebersicht({ nr }: { nr: number }) {
  const { daten: d, spiel } = useKurs();
  const rd = spiel.runden[nr];
  const kriterien = rd.kriterien ?? [];
  const gruppen = [...d.gruppen].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Karte weiss className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <caption className="px-4 pb-1 pt-3 text-left text-base font-extrabold">Bewertung auf einen Blick</caption>
        <thead>
          <tr className="border-b-2 border-tinte text-left align-bottom">
            <th className="px-4 py-2">Gruppe</th>
            {rd.optionen.length > 0 && <th className="px-2 py-2">Wahl</th>}
            {kriterien.map((k, i) => <th key={i} className="max-w-[9rem] px-2 py-2 text-xs font-bold leading-tight text-grau-text">{k}</th>)}
            <th className="px-2 py-2 text-right">Punkte</th>
            <th className="px-4 py-2 text-right">Würfel</th>
          </tr>
        </thead>
        <tbody>
          {gruppen.map((g) => {
            const a = d.abgaben.find((x) => x.gruppeId === g.id && x.runde === nr);
            const b = d.bewertungen.find((x) => x.gruppeId === g.id && x.runde === nr);
            return (
              <tr key={g.id} className="border-b border-grau-linie">
                <td className="px-4 py-2"><span className="font-bold">{g.name}</span> <span className="text-grau">· {spiel.akteure.find((x) => x.id === g.akteur)?.kurz}</span>
                  {(!a || a.status === "entwurf") && <span className="ml-2 text-xs text-warn">keine Abgabe</span>}</td>
                {rd.optionen.length > 0 && <td className="px-2 py-2 font-bold">{a?.entscheidung.option ?? "–"}</td>}
                {kriterien.map((_, i) => (
                  <td key={i} className="px-2 py-2">{b?.kriterien.includes(i)
                    ? <Check className="h-4 w-4 text-gut" aria-label="erfüllt" />
                    : <span className="text-grau" aria-label="nicht erfüllt">–</span>}</td>
                ))}
                <td className="px-2 py-2 text-right font-extrabold tabular-nums">{b ? `${b.punkte}/${rd.maxPunkte}` : "–"}</td>
                <td className="px-4 py-2 text-right tabular-nums">{b?.wurf ?? "–"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Karte>
  );
}
