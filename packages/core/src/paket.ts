/**
 * Das Spielpaket: alles, was ein Planspiel ausmacht, als Daten.
 * Die Oberfläche kennt nur diese Typen, nie ein konkretes Spiel.
 */

export type KennzahlFormat = "prozent" | "zahl" | "skala" | "ampel" | "geld";

export interface KennzahlDefinition {
  id: string;
  name: string;
  /** Kurze Erklärung für die Legende "Kennzahlen erklärt". */
  erklaerung: string;
  /** Ausführlicher Text für die Infobox beim Drüberfahren. Fehlt er, gilt die Erklärung. */
  info?: string;
  format: KennzahlFormat;
  min?: number;
  max?: number;
  /** Ab diesem Wert gilt die Kennzahl als gut (grüner Balken). */
  gutAb?: number;
  richtung: "hoeher_besser" | "niedriger_besser";
  /** Für Ampeln: Bezeichnungen der Stufen, von gut nach schlecht. */
  stufen?: string[];
  /** Spalte in der Vergleichstabelle anzeigen. */
  inTabelle: boolean;
}

export interface RessourceDefinition {
  id: string;
  name: string;
  einheit: string;
  proRunde: number;
  /** Wird ein Rest in die nächste Runde übertragen? */
  uebertrag: boolean;
  /** Text für die Infobox. Fehlt er, wird einer aus den Zahlen gebaut. */
  erklaerung?: string;
}

export interface Akteur {
  id: string;
  name: string;
  kurz: string;
  farbe: string;
  start: Record<string, number>;
}

export interface Option {
  key: string;
  label: string;
  kosten: Record<string, number>;
  /** Wirkungen sind Sache der Fabrik. Sie werden Teilnehmenden nicht ausgeliefert. */
  wirkung?: Record<string, unknown>;
  hinweis?: string;
}

export interface Zusatzmassnahme extends Option {
  /** Was die Maßnahme ist. Sichtbar für Teilnehmende, deshalb ohne Wirkungen. */
  beschreibung?: string;
  /** Braucht eine Partnergruppe, die das Gegenstück wählt. */
  partner?: { gegenstueck: string };
  /** Maßnahmen, die nicht zusammen mit dieser gewählt werden können (z. B. kleines und großes Teamevent). */
  ausschluss?: string[];
}

export interface Zufallskarte {
  wurf: number;
  label: string;
  text: string;
  wirkung?: Record<string, unknown>;
}

export interface RundenInhalt {
  nr: number;
  titel: string;
  termin?: string;
  ereignis: string;
  quelle?: { text: string; url?: string };
  /** Lage je Akteur-ID. */
  lage: Record<string, string>;
  auftrag: string;
  optionen: Option[];
  bewertung: string;
  /** Höchstzahl Begründungspunkte in dieser Runde. */
  maxPunkte: number;
  /** Bewertungskriterien zum Abhaken. Jedes erfüllte Kriterium gibt einen Begründungspunkt. */
  kriterien?: string[];
  /** Höchstzahl Zeichen der Begründung in dieser Runde. Ohne Angabe gilt der Wert des Pakets. */
  maxZeichen?: number;
  /** Musterlösung und Erklärung. Teilnehmende sehen sie erst, wenn die Runde ausgewertet ist. */
  loesung?: { kurz: string; punkte: string[] };
  wirkungAlle?: Record<string, Record<string, number>>;
}

export interface Spielpaket {
  id: string;
  version: number;
  name: string;
  thema: string;
  /** Welche Fabrik das Paket ausführt. */
  fabrik: string;
  begriffe: { akteur: string; akteure: string; gesamtwert: string };
  /** Höchstzahl Zeichen einer Begründung, wenn die Runde nichts anderes sagt. */
  begruendungMaxZeichen?: number;
  /** Infobox-Texte für weitere Werte, z. B. gesamtwert, fte, soll, zugang. */
  glossar?: Record<string, string>;
  akteure: Akteur[];
  kennzahlen: KennzahlDefinition[];
  ressourcen: RessourceDefinition[];
  ziel: { text: string; bedingungen: { id: string; text: string }[] };
  runden: RundenInhalt[];
  zusatz: Zusatzmassnahme[];
  zufall: Zufallskarte[];
  /** Fabrikspezifische Regeln, z. B. Strafen oder Gewichte. */
  regeln: Record<string, unknown>;
}

/** Was Teilnehmende sehen dürfen: ohne Wirkungen und Auswertungshinweise. */
export type OeffentlichesPaket = Omit<Spielpaket, "runden" | "zusatz" | "zufall" | "regeln"> & {
  /** Hinweise zu den Optionen und die Musterlösung sind nur bei ausgewerteten Runden dabei. */
  runden: (Omit<RundenInhalt, "optionen" | "wirkungAlle"> & { optionen: (Omit<Option, "wirkung" | "hinweis"> & { hinweis?: string })[] })[];
  zusatz: Omit<Zusatzmassnahme, "wirkung" | "hinweis">[];
  zufall: Zufallskarte[];
};

/**
 * aufgeloestBis: Runden bis einschließlich dieser Nummer sind ausgewertet. Für sie bleiben die
 * fachlichen Hinweise zu den Optionen und die Musterlösung drin, Wirkungen bleiben immer verborgen.
 */
export function oeffentlich(p: Spielpaket, aufgeloestBis = -1): OeffentlichesPaket {
  const { regeln: _r, ...rest } = p;
  return {
    ...rest,
    runden: p.runden.map(({ wirkungAlle: _w, loesung, ...r }) => {
      const auf = r.nr <= aufgeloestBis;
      return {
        ...r,
        ...(auf && loesung ? { loesung } : {}),
        optionen: r.optionen.map(({ wirkung: _x, hinweis, ...o }) => (auf && hinweis ? { ...o, hinweis } : o)),
      };
    }),
    zusatz: p.zusatz.map(({ wirkung: _x, hinweis: _h, ...z }) => z),
    zufall: p.zufall.map(({ wirkung: _x, ...z }) => z),
  };
}

/** Obergrenze, wenn weder Runde noch Paket eine Zeichengrenze nennen. */
export const BEGRUENDUNG_MAX_STANDARD = 5000;

export function maxZeichen(p: { begruendungMaxZeichen?: number; runden: { maxZeichen?: number }[] }, runde: number) {
  return p.runden[runde]?.maxZeichen ?? p.begruendungMaxZeichen ?? BEGRUENDUNG_MAX_STANDARD;
}

/**
 * Zeichen, wie sie die Leserin sieht: ohne Formatierungszeichen (**fett**, *kursiv*, Listenpunkte).
 * Frontend und Backend zählen gleich.
 */
export function sichtbareZeichen(text: string) {
  return text
    .replace(/\*\*|\*/g, "")
    .replace(/^[ \t]*(?:[-•]|\d+\.)[ \t]+/gm, "")
    .trim().length;
}

/** Gewählte Zusatzmaßnahmen, die sich gegenseitig ausschließen, als Paare [a, b]. */
export function ausschluesse(zusatz: { key: string; ausschluss?: string[] }[], gewaehlt: string[]) {
  const paare: [string, string][] = [];
  for (const k of gewaehlt) for (const x of zusatz.find((z) => z.key === k)?.ausschluss ?? [])
    if (gewaehlt.includes(x) && !paare.some(([a, b]) => (a === x && b === k))) paare.push([k, x]);
  return paare;
}
