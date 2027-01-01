"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { MOODS, pretty, today } from "@/lib/data";
import { useJournal } from "@/components/Journal";
import { TaskList, useTasks } from "@/components/Tasks";
import { Calendar } from "@/components/Calendar";

function CalendarView() {
  const param = useSearchParams().get("date");
  const [date, setDate] = useState(param && /^\d{4}-\d{2}-\d{2}$/.test(param) ? param : today());
  const store = useTasks();
  const { entries, status } = useJournal();
  const dayEntries = entries.filter((e) => e.date === date);

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Calendar</h1>
      <div className="grid items-start gap-5 lg:grid-cols-[1.2fr_1fr]">
        <section className="card">
          <Calendar selected={date} onSelect={setDate}
            mark={(d) => {
              const count = store.tasks.filter((t) => t.date === d).length;
              return (
                <>
                  {count > 0 && <span className="rounded-full bg-accent px-1 text-[9px] text-accent-ink" title={`${count} tasks`}>{count}</span>}
                  {entries.some((e) => e.date === d) && <span className="text-amber-500" title="Journal entry">★</span>}
                </>
              );
            }} />
          <p className="mt-3 text-xs text-muted">
            <span className="rounded-full bg-accent px-1.5 text-accent-ink">1</span> tasks · <span className="text-amber-500">★</span> journal entry
            {!status?.unlocked && " (unlock your journal to see these)"}
          </p>
        </section>
        <section className="card space-y-4">
          <h2 className="text-xl font-bold">{pretty(date)}</h2>
          {store.error && <p role="alert" className="text-red-600">{store.error}</p>}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-bold">Tasks</h3>
              <button className="btn btn-soft" onClick={() => store.create(date)}><Plus size={16} />Add task</button>
            </div>
            <TaskList list={store.tasks.filter((t) => t.date === date)} store={store} empty="No tasks for this day." showDate={false} />
          </div>
          <div>
            <h3 className="mb-2 font-bold">Journal</h3>
            {!status?.unlocked ? (
              <Link href="/journal" className="text-sm font-bold text-accent-text underline">Unlock to view entries</Link>
            ) : (
              <div className="space-y-2">
                {dayEntries.map((e) => (
                  <Link key={e.id} href={`/journal?entry=${e.id}`} className="block rounded-2xl border border-line p-3 hover:bg-soft">
                    <p className="font-bold">{e.mood && MOODS[e.mood].emoji} {e.title}</p>
                    <p className="line-clamp-2 text-sm text-muted">{e.content}</p>
                  </Link>
                ))}
                <Link href={`/journal?date=${date}`} className="btn btn-soft">Write for this day</Link>
              </div>
            )}
          </div>
        </section>
      </div>
      {store.modal}
    </div>
  );
}

export default function Page() {
  return <Suspense><CalendarView /></Suspense>;
}
