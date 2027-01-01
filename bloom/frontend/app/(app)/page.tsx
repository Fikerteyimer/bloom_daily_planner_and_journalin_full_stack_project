"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LockKeyhole, Plus } from "lucide-react";
import { fromIso, MOODS, percent, pretty, today, weekDays } from "@/lib/data";
import { useAuth } from "@/components/Providers";
import { useJournal } from "@/components/Journal";
import { TaskList, useTasks } from "@/components/Tasks";
import { Calendar } from "@/components/Calendar";
import { Flower, Progress } from "@/components/ui";

const QUOTES = [
  "Bloom at your own pace.",
  "Small steps still move you forward.",
  "Your feelings are allowed to take up space.",
  "Be as kind to yourself as you are to others.",
  "Today is a fresh page.",
  "Rest is part of growing.",
  "You do not have to do it all at once.",
  "Notice one lovely thing today.",
  "Progress can be quiet.",
  "Your story is worth writing down.",
];

export default function Dashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const { entries, status } = useJournal();
  const store = useTasks();
  const date = today();
  const hour = new Date().getHours();
  const part = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  const todays = store.tasks.filter((t) => t.date === date);
  const week = weekDays(date);
  const weekTasks = store.tasks.filter((t) => week.includes(t.date));
  const latest = entries[0];

  return (
    <div className="space-y-5">
      <header className="card relative overflow-hidden !p-7">
        <Flower className="absolute -right-6 -top-8 h-36 w-36 opacity-60" />
        <p className="text-sm font-bold text-accent-text">{pretty(date)}</p>
        <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Good {part}, {user!.nickname}!</h1>
        <p className="mt-3 max-w-lg italic text-muted">✦ {QUOTES[Math.floor(fromIso(date).getTime() / 86_400_000) % QUOTES.length]}</p>
      </header>

      {store.error && <p role="alert" className="card text-red-600">{store.error}</p>}

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xl font-bold">Today&apos;s tasks</h2>
            <button className="btn" onClick={() => store.create()}><Plus size={16} />Add</button>
          </div>
          <Progress label="Today's progress" value={percent(todays)} />
          <div className="mt-3"><TaskList list={todays.slice(0, 5)} store={store} empty="Nothing planned yet. A soft day ✿" showDate={false} /></div>
          <Link href="/planner" className="mt-3 inline-block text-sm font-bold text-accent-text underline">Open planner</Link>
        </section>

        <section className="card">
          <h2 className="mb-3 text-xl font-bold">From your diary</h2>
          {!status?.unlocked ? (
            <div className="py-6 text-center">
              <LockKeyhole className="mx-auto mb-2 text-accent-text" />
              <p className="mb-3 text-sm text-muted">Your words are tucked away safely.</p>
              <Link href="/journal" className="btn btn-soft">{status?.configured ? "Unlock journal" : "Start your journal"}</Link>
            </div>
          ) : latest ? (
            <Link href={`/journal?entry=${latest.id}`} className="block">
              <p className="text-xs font-bold text-accent-text">{pretty(latest.date)} {latest.mood && MOODS[latest.mood].emoji}</p>
              <h3 className="text-lg font-bold">{latest.title}</h3>
              <p className="line-clamp-5 whitespace-pre-wrap text-sm text-muted">{latest.content}</p>
            </Link>
          ) : (
            <Link href="/journal" className="btn btn-soft">Write your first entry</Link>
          )}
        </section>

        <section className="card lg:col-span-2">
          <h2 className="mb-3 text-xl font-bold">Your week</h2>
          <Progress label={`${weekTasks.filter((t) => t.completed).length} of ${weekTasks.length} tasks done`} value={percent(weekTasks)} />
          <div className="mt-4 grid h-36 grid-cols-7 items-end gap-2">
            {week.map((d) => {
              const list = weekTasks.filter((t) => t.date === d);
              const done = list.filter((t) => t.completed).length;
              return (
                <div key={d} className="flex h-full flex-col items-center justify-end gap-1 text-xs">
                  <span className="font-bold">{list.length ? `${done}/${list.length}` : "·"}</span>
                  <div className="flex w-full max-w-8 flex-1 items-end overflow-hidden rounded-full bg-soft">
                    <div className="w-full rounded-full bg-accent transition-all" style={{ height: `${percent(list)}%` }} />
                  </div>
                  <span className={d === date ? "font-bold text-accent-text" : "text-muted"}>{pretty(d, { weekday: "short" })}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card">
          <Calendar selected={date} onSelect={(d) => router.push(`/calendar?date=${d}`)}
            mark={(d) => (
              <>
                {store.tasks.some((t) => t.date === d) && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
                {entries.some((e) => e.date === d) && <span className="text-amber-500">★</span>}
              </>
            )} />
        </section>
      </div>
      {store.modal}
    </div>
  );
}
