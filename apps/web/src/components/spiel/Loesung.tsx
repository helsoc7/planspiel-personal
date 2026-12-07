import type { OeffentlichesPaket } from "@planspiel/core";
import { Lightbulb } from "lucide-react";
import { cn } from "@/lib/cn";

type Runde = OeffentlichesPaket["runden"][number];

/** Musterlösung einer Runde mit fachlicher Einordnung jeder Option. Leer, solange es nichts zu zeigen gibt. */
export function Loesung({ runde, gewaehlt, druck }: { runde: Runde; gewaehlt?: string; druck?: boolean }) {
  const mitHinweis = runde.optionen.filter((o) => o.hinweis);
  if (!runde.loesung && !mitHinweis.length) return null;
  return (
    <div className={cn("flex flex-col gap-3 text-sm", !druck && "rounded-lg border border-hell bg-hell-aktiv p-4")}>
      {runde.loesung && (
        <div>
          <div className="flex items-center gap-1.5 font-extrabold text-navy"><Lightbulb className="h-4 w-4 print:hidden" />Musterlösung</div>
          <p className="mt-1">{runde.loesung.kurz}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {runde.loesung.punkte.map((p, i) => <li key={i}>{p}</li>)}
          </ul>
        </div>
      )}
      {!!mitHinweis.length && (
        <div>
          <div className="font-extrabold text-navy">Die Optionen im Überblick</div>
          <ul className="mt-1 space-y-1.5">
            {mitHinweis.map((o) => (
              <li key={o.key} className={cn(o.key === gewaehlt && "font-semibold")}>
                <span className="font-bold">{o.key} · {o.label}</span>{o.key === gewaehlt && <span className="ml-1.5 rounded bg-navy px-1.5 py-0.5 text-[11px] font-bold text-white print:border print:border-navy print:bg-transparent print:text-navy">eure Wahl</span>}
                <span className="block font-normal text-grau-text">{o.hinweis}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
