"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { fromIso, iso, pretty, today } from "@/lib/data";

type Props = {
  selected: string;
  onSelect: (date: string) => void;
  /** Small markers drawn under a day. */
  mark?: (date: string) => React.ReactNode;
};

export function Calendar({ selected, onSelect, mark }: Props) {
  const [month, setMonth] = useState(() => selected.slice(0, 7));
  const first = fromIso(`${month}-01`);
  const blanks = (first.getDay() + 6) % 7;
  const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const move = (n: number) => setMonth(iso(new Date(first.getFullYear(), first.getMonth() + n, 1)).slice(0, 7));

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button className="rounded-full p-2 hover:bg-soft" onClick={() => move(-1)} aria-label="Previous month"><ChevronLeft size={18} /></button>
        <h3 className="font-bold">{pretty(`${month}-01`, { month: "long", year: "numeric" })}</h3>
        <button className="rounded-full p-2 hover:bg-soft" onClick={() => move(1)} aria-label="Next month"><ChevronRight size={18} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-sm">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => <span key={d} className="text-xs font-bold text-muted">{d}</span>)}
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, "0")}`;
          return (
            <button key={date} onClick={() => onSelect(date)} aria-label={pretty(date)} aria-pressed={date === selected}
              className={`flex min-h-11 flex-col items-center justify-center rounded-xl transition hover:bg-soft ${date === selected ? "bg-soft ring-2 ring-accent" : ""} ${date === today() ? "font-bold text-accent-text underline" : ""}`}>
              {i + 1}
              <span className="flex h-3.5 items-center gap-0.5 text-[11px] leading-none">{mark?.(date)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
