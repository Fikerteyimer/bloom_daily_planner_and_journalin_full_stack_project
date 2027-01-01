"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { addDays, percent, pretty, today, weekDays } from "@/lib/data";
import { TaskList, useTasks } from "@/components/Tasks";
import { Progress } from "@/components/ui";

const VIEWS = { today: "Today", day: "By day", week: "By week", upcoming: "Upcoming", completed: "Completed", all: "All tasks" };

export default function Planner() {
  const store = useTasks();
  const [view, setView] = useState<keyof typeof VIEWS>("today");
  const [day, setDay] = useState(today());
  const [status, setStatus] = useState("all");
  const [priority, setPriority] = useState("all");
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");

  const week = weekDays(day);
  const inView = store.tasks.filter((t) =>
    view === "today" ? t.date === today()
    : view === "day" ? t.date === day
    : view === "week" ? week.includes(t.date)
    : view === "upcoming" ? t.date > today() && !t.completed
    : view === "completed" ? t.completed
    : true);
  const shown = inView.filter((t) =>
    (status === "all" || t.completed === (status === "completed")) &&
    (priority === "all" || t.priority === priority) &&
    (category === "all" || t.category === category) &&
    `${t.title} ${t.description}`.toLowerCase().includes(query.toLowerCase()));
  const todays = store.tasks.filter((t) => t.date === today());
  const step = view === "week" ? 7 : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-bold">Daily Planner</h1>
        <button className="btn" onClick={() => store.create(view === "day" ? day : today())}><Plus size={17} />New task</button>
      </div>
      <div className="card"><Progress label="Daily completion" value={percent(todays)} /></div>
      <div className="flex flex-wrap gap-2">
        {Object.entries(VIEWS).map(([k, label]) => (
          <button key={k} className="chip" aria-pressed={view === k} onClick={() => setView(k as keyof typeof VIEWS)}>{label}</button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-4">
        <input className="input" placeholder="Search tasks" aria-label="Search tasks" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className="input" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">Any status</option><option value="pending">Pending</option><option value="completed">Completed</option>
        </select>
        <select className="input" aria-label="Filter by priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="all">Any priority</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
        </select>
        <select className="input" aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">Any category</option>
          {[...new Set(store.tasks.map((t) => t.category))].map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      {store.error && <p role="alert" className="card text-red-600">{store.error}</p>}

      {(view === "day" || view === "week") && (
        <div className="flex items-center justify-center gap-2">
          <button className="btn btn-soft" aria-label="Earlier" onClick={() => setDay(addDays(day, -step))}><ChevronLeft size={17} /></button>
          <input type="date" className="input !w-auto" aria-label="Choose date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
          <button className="btn btn-soft" aria-label="Later" onClick={() => setDay(addDays(day, step))}><ChevronRight size={17} /></button>
        </div>
      )}

      {view === "week" ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {week.map((d) => (
            <section key={d} className="card">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-bold">{pretty(d, { weekday: "long", day: "numeric", month: "short" })}</h2>
                <button className="rounded-full p-2 hover:bg-soft" aria-label={`Add task on ${pretty(d)}`} onClick={() => store.create(d)}><Plus size={17} /></button>
              </div>
              <TaskList list={shown.filter((t) => t.date === d)} store={store} empty="Free and breezy" showDate={false} />
            </section>
          ))}
        </div>
      ) : (
        <section className="card"><TaskList list={shown} store={store} empty="No tasks here. Enjoy the quiet ✿" /></section>
      )}
      {store.modal}
    </div>
  );
}
