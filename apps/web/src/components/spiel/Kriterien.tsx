import { CheckCircle2, Circle } from "lucide-react";

/** Welche Bewertungskriterien eine Gruppe erfüllt hat. */
export function KriterienListe({ kriterien, erfuellt }: { kriterien?: string[]; erfuellt?: number[] }) {
  if (!kriterien?.length) return null;
  return (
    <ul className="flex flex-col gap-1">
      {kriterien.map((k, i) => {
        const ok = !!erfuellt?.includes(i);
        return (
          <li key={i} className={ok ? "flex items-start gap-1.5" : "flex items-start gap-1.5 text-grau"}>
            {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gut" aria-label="erfüllt" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0" aria-label="nicht erfüllt" />}
            <span>{k}</span>
          </li>
        );
      })}
    </ul>
  );
}
