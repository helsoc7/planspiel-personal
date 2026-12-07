import { Fragment, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Bold, Eye, Italic, List, ListOrdered, PencilLine } from "lucide-react";
import { sichtbareZeichen } from "@planspiel/core";
import { cn } from "@/lib/cn";

/*
 * Einfache Formatierung für Begründungen: **fett**, *kursiv*, Aufzählungen mit "- " und
 * nummerierte Listen mit "1. ". Gerendert wird nur über React-Elemente, nie als HTML.
 */

const LISTE_PUNKT = /^\s*[-•]\s+(.*)$/;
const LISTE_NUMMER = /^\s*\d+\.\s+(.*)$/;

function inline(text: string, schluessel: string): ReactNode[] {
  const teile: ReactNode[] = [];
  const muster = /\*\*(.+?)\*\*|\*(?!\s)(.+?)\*/g;
  let rest = 0, i = 0, m: RegExpExecArray | null;
  while ((m = muster.exec(text))) {
    if (m.index > rest) teile.push(text.slice(rest, m.index));
    teile.push(m[1] !== undefined ? <strong key={`${schluessel}-${i++}`}>{m[1]}</strong> : <em key={`${schluessel}-${i++}`}>{m[2]}</em>);
    rest = muster.lastIndex;
  }
  if (rest < text.length) teile.push(text.slice(rest));
  return teile;
}

/** Zeigt formatierten Text an: Absätze, Listen, fett und kursiv. */
export function FormatText({ text, className }: { text: string; className?: string }) {
  const bloecke: ReactNode[] = [];
  let absatz: string[] = [];
  let liste: { typ: "ul" | "ol"; punkte: string[] } | null = null;
  const absatzFertig = () => {
    if (!absatz.length) return;
    const k = `p${bloecke.length}`;
    bloecke.push(<p key={k}>{absatz.map((z, i) => <Fragment key={i}>{i > 0 && <br />}{inline(z, `${k}-${i}`)}</Fragment>)}</p>);
    absatz = [];
  };
  const listeFertig = () => {
    if (!liste) return;
    const k = `l${bloecke.length}`;
    const punkte = liste.punkte.map((p, i) => <li key={i}>{inline(p, `${k}-${i}`)}</li>);
    bloecke.push(liste.typ === "ul" ? <ul key={k} className="list-disc space-y-0.5 pl-5">{punkte}</ul> : <ol key={k} className="list-decimal space-y-0.5 pl-5">{punkte}</ol>);
    liste = null;
  };
  for (const zeile of text.replace(/\r\n/g, "\n").split("\n")) {
    const pu = zeile.match(LISTE_PUNKT), nu = zeile.match(LISTE_NUMMER);
    if (pu || nu) {
      absatzFertig();
      const typ = pu ? "ul" : "ol";
      if (liste && liste.typ !== typ) listeFertig();
      if (!liste) liste = { typ, punkte: [] };
      liste.punkte.push((pu ?? nu)![1]);
    } else if (!zeile.trim()) {
      absatzFertig(); listeFertig();
    } else {
      listeFertig(); absatz.push(zeile);
    }
  }
  absatzFertig(); listeFertig();
  return <div className={cn("flex flex-col gap-2 leading-relaxed", className)}>{bloecke}</div>;
}

/** Textfeld mit Formatierungsleiste, Vorschau und Zeichenzähler. */
export function TextEditor({ id, wert, aendern, max, gesperrt, platzhalter, zeilen = 9 }: {
  id: string; wert: string; aendern: (v: string) => void; max: number; gesperrt?: boolean; platzhalter?: string; zeilen?: number;
}) {
  const feld = useRef<HTMLTextAreaElement>(null);
  const [vorschau, setVorschau] = useState(false);
  const anzahl = sichtbareZeichen(wert);
  const zuLang = anzahl > max;

  // Cursor direkt nach dem Rendern setzen, bevor der nächste Tastendruck kommt
  const cursor = useRef<[number, number] | null>(null);
  useLayoutEffect(() => {
    if (!cursor.current || !feld.current) return;
    feld.current.focus();
    feld.current.setSelectionRange(...cursor.current);
    cursor.current = null;
  }, [wert]);
  const setzen = (neu: string, von: number, bis = von) => {
    cursor.current = [von, bis];
    aendern(neu);
  };
  function umschliessen(zeichen: string, beispiel: string) {
    const t = feld.current; if (!t) return;
    const { selectionStart: a, selectionEnd: b } = t;
    const auswahl = wert.slice(a, b) || beispiel;
    setzen(wert.slice(0, a) + zeichen + auswahl + zeichen + wert.slice(b), a + zeichen.length, a + zeichen.length + auswahl.length);
  }
  function liste(nummeriert: boolean) {
    const t = feld.current; if (!t) return;
    const a = wert.lastIndexOf("\n", t.selectionStart - 1) + 1;
    let b = wert.indexOf("\n", t.selectionEnd); if (b < 0) b = wert.length;
    const teile = wert.slice(a, b).split("\n");
    const muster = nummeriert ? /^\s*\d+\.\s+/ : /^\s*[-•]\s+/;
    const schonListe = teile.every((z) => muster.test(z));
    const neu = teile.map((z, i) => schonListe ? z.replace(muster, "") : (nummeriert ? `${i + 1}. ` : "- ") + z.replace(/^\s*(?:[-•]|\d+\.)\s+/, "")).join("\n");
    setzen(wert.slice(0, a) + neu + wert.slice(b), a + neu.length);
  }
  function taste(e: KeyboardEvent<HTMLTextAreaElement>) {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "b") { e.preventDefault(); umschliessen("**", "fett"); return; }
    if (mod && e.key.toLowerCase() === "i") { e.preventDefault(); umschliessen("*", "kursiv"); return; }
    if (e.key !== "Enter" || e.shiftKey || mod) return;
    // In einer Liste: Enter setzt den nächsten Punkt, Enter auf einem leeren Punkt beendet die Liste
    const t = e.currentTarget;
    const a = wert.lastIndexOf("\n", t.selectionStart - 1) + 1;
    const zeile = wert.slice(a, t.selectionStart);
    const m = zeile.match(/^(\s*)([-•]|(\d+)\.)\s+(.*)$/);
    if (!m) return;
    e.preventDefault();
    if (!m[4].trim()) { setzen(wert.slice(0, a) + wert.slice(t.selectionStart), a); return; }
    const naechster = m[3] ? `${m[1]}${Number(m[3]) + 1}. ` : `${m[1]}${m[2]} `;
    const pos = t.selectionStart;
    setzen(wert.slice(0, pos) + "\n" + naechster + wert.slice(t.selectionEnd), pos + 1 + naechster.length);
  }

  const knopf = "inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-md px-2 text-sm font-bold text-grau-text hover:bg-hell-aktiv hover:text-navy disabled:opacity-40 [&_svg]:h-4 [&_svg]:w-4";
  return (
    <div className={cn("overflow-hidden rounded-lg border bg-white focus-within:border-navy", zuLang ? "border-schlecht" : "border-grau-rahmen")}>
      <div role="toolbar" aria-label="Formatierung" className="flex flex-wrap items-center gap-0.5 border-b border-grau-linie bg-grau-flaeche px-1.5 py-1">
        <button type="button" className={knopf} onClick={() => umschliessen("**", "fett")} disabled={gesperrt || vorschau} aria-label="Fett" title="Fett (Strg+B)"><Bold /></button>
        <button type="button" className={knopf} onClick={() => umschliessen("*", "kursiv")} disabled={gesperrt || vorschau} aria-label="Kursiv" title="Kursiv (Strg+I)"><Italic /></button>
        <span className="mx-1 h-5 w-px bg-grau-linie" />
        <button type="button" className={knopf} onClick={() => liste(false)} disabled={gesperrt || vorschau} aria-label="Aufzählung" title="Aufzählung"><List /></button>
        <button type="button" className={knopf} onClick={() => liste(true)} disabled={gesperrt || vorschau} aria-label="Nummerierte Liste" title="Nummerierte Liste"><ListOrdered /></button>
        <span className="flex-1" />
        <button type="button" className={cn(knopf, vorschau && "bg-white text-navy")} onClick={() => setVorschau((v) => !v)} aria-pressed={vorschau}>
          {vorschau ? <><PencilLine />Bearbeiten</> : <><Eye />Vorschau</>}
        </button>
      </div>
      {vorschau
        ? <div className="min-h-[14rem] px-4 py-3 text-sm">{wert.trim() ? <FormatText text={wert} /> : <span className="text-grau">Noch nichts geschrieben.</span>}</div>
        : <textarea ref={feld} id={id} rows={zeilen} value={wert} onChange={(e) => aendern(e.target.value)} onKeyDown={taste} disabled={gesperrt}
            placeholder={platzhalter} aria-describedby={`${id}-zaehler`}
            className="block w-full resize-y px-4 py-3 text-base leading-relaxed outline-none disabled:bg-grau-flaeche" />}
      <div id={`${id}-zaehler`} aria-live="polite" className={cn("flex flex-wrap items-center justify-between gap-2 border-t border-grau-linie px-3 py-1.5 text-xs", zuLang ? "bg-schlecht-flaeche font-bold text-schlecht-text" : "text-grau")}>
        <span>**fett**, *kursiv*, „- “ für Aufzählungen, „1. “ für Nummern</span>
        <span className="tabular-nums">{zuLang ? `${(anzahl - max).toLocaleString("de-DE")} Zeichen zu viel · ` : ""}{anzahl.toLocaleString("de-DE")} / {max.toLocaleString("de-DE")} Zeichen</span>
      </div>
    </div>
  );
}
