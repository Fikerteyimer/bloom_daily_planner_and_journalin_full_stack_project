"use client";
import { useState } from "react";
import Link from "next/link";
import { MOODS, pretty, today, type Mood } from "@/lib/data";
import { JournalGate, useJournal } from "@/components/Journal";
import { Calendar } from "@/components/Calendar";

function Memories() {
  const { entries } = useJournal();
  const [year, setYear] = useState("all");
  const [month, setMonth] = useState("all");
  const [mood, setMood] = useState<Mood | null>(null);
  const [day, setDay] = useState(today());
  const [newest, setNewest] = useState(true);

  const period = entries.filter((e) =>
    (year === "all" || e.date.startsWith(year)) && (month === "all" || e.date.slice(5, 7) === month));
  const shown = period.filter((e) => !mood || e.mood === mood).sort((a, b) => (newest ? -1 : 1) * a.date.localeCompare(b.date));
  const months = [...new Set(shown.map((e) => e.date.slice(0, 7)))];
  const counts = Object.keys(MOODS).map((k) => ({ key: k as Mood, n: period.filter((e) => e.mood === k).length }));
  const max = Math.max(1, ...counts.map((c) => c.n));
  const dayEntries = entries.filter((e) => e.date === day);

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">My Memories</h1>
      <div className="flex flex-wrap gap-2">
        <select className="input !w-auto" aria-label="Year" value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="all">All years</option>
          {[...new Set(entries.map((e) => e.date.slice(0, 4)))].map((y) => <option key={y}>{y}</option>)}
        </select>
        <select className="input !w-auto" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)}>
          <option value="all">All months</option>
          {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((m) => (
            <option key={m} value={m}>{pretty(`2000-${m}-01`, { month: "long" })}</option>
          ))}
        </select>
        <button className="btn btn-soft" onClick={() => setNewest(!newest)}>{newest ? "Newest first" : "Oldest first"}</button>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 text-xl font-bold">Mood garden</h2>
          <ul className="space-y-2">
            {counts.map(({ key, n }) => (
              <li key={key}>
                <button onClick={() => setMood(mood === key ? null : key)} aria-pressed={mood === key}
                  className={`grid w-full grid-cols-[8rem_1fr_2rem] items-center gap-2 rounded-xl px-2 py-1 text-sm hover:bg-soft ${mood === key ? "bg-soft" : ""}`}>
                  <span className="text-left font-bold">{MOODS[key].emoji} {MOODS[key].label}</span>
                  <span className="h-2.5 rounded-full bg-soft"><span className="block h-full rounded-full bg-accent" style={{ width: `${(n / max) * 100}%` }} /></span>
                  <span className="text-right">{n}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">Tap a mood to filter the timeline.</p>
        </section>
        <section className="card">
          <Calendar selected={day} onSelect={setDay}
            mark={(d) => {
              const e = entries.find((x) => x.date === d);
              return e ? <span>{e.mood ? MOODS[e.mood].emoji : "★"}</span> : null;
            }} />
          <div className="mt-2 space-y-1 text-sm">
            {dayEntries.map((e) => <Link key={e.id} className="block font-bold text-accent-text underline" href={`/journal?entry=${e.id}`}>{e.title}</Link>)}
            {!dayEntries.length && <Link className="text-muted underline" href={`/journal?date=${day}`}>No entry on this day. Write one</Link>}
          </div>
        </section>
      </div>
      {!shown.length && <p className="card text-center text-muted">No memories here yet. Your first page is waiting ✿</p>}
      {months.map((m) => (
        <section key={m}>
          <h2 className="mb-2 text-xl font-bold">{pretty(`${m}-01`, { month: "long", year: "numeric" })}</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.filter((e) => e.date.startsWith(m)).map((e) => (
              <Link key={e.id} href={`/journal?entry=${e.id}`} className="card block transition hover:-translate-y-1">
                <p className="text-xs font-bold text-accent-text">{pretty(e.date, { weekday: "short", day: "numeric", month: "short" })}</p>
                <h3 className="font-bold">{e.mood && MOODS[e.mood].emoji} {e.title}</h3>
                <p className="line-clamp-3 break-words text-sm text-muted">{e.content}</p>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function Page() {
  return <JournalGate><Memories /></JournalGate>;
}
