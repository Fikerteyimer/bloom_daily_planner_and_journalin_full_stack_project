"use client";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Clock, Pencil, Trash2 } from "lucide-react";
import { api, message } from "@/lib/api";
import { pretty, today, type Task } from "@/lib/data";
import { Modal } from "./ui";

const CATEGORIES = ["Personal", "Work", "Study", "Home", "Self-care", "Health"];
const PRIORITY_STYLE = {
  low: "bg-emerald-500/15",
  medium: "bg-amber-500/20",
  high: "bg-rose-500/25",
};

export function useTasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Partial<Task> | null>(null);

  const load = useCallback(async () => {
    try {
      setTasks(await api<Task[]>("/tasks"));
      setError("");
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function run(request: Promise<unknown>) {
    try {
      await request;
      await load();
    } catch (e) {
      setError(message(e));
    }
  }

  return {
    tasks, loading, error,
    create: (date = today()) => setEditing({ date }),
    edit: (t: Task) => setEditing(t),
    toggle: (t: Task) => run(api(`/tasks/${t.id}`, "PATCH", { completed: !t.completed })),
    remove: (t: Task) => {
      if (confirm(`Delete “${t.title}”?`)) run(api(`/tasks/${t.id}`, "DELETE"));
    },
    modal: <TaskModal task={editing} onClose={() => setEditing(null)} onSaved={load} />,
  };
}
export type TaskStore = ReturnType<typeof useTasks>;

function TaskModal({ task, onClose, onSaved }: { task: Partial<Task> | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setError(""), [task]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const body = { ...f, deadline: f.deadline || null, category: f.category.trim() || "Personal" };
    setBusy(true);
    try {
      await api(task?.id ? `/tasks/${task.id}` : "/tasks", task?.id ? "PATCH" : "POST", body);
      await onSaved();
      onClose();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={Boolean(task)} title={task?.id ? "Edit task" : "A new little task ✿"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <label className="label">Title<input className="input" name="title" defaultValue={task?.title} required maxLength={140} /></label>
        <label className="label">Description<textarea className="input" name="description" rows={3} defaultValue={task?.description} maxLength={2000} /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="label">Date<input className="input" type="date" name="date" defaultValue={task?.date} required /></label>
          <label className="label">Deadline (optional)<input className="input" type="datetime-local" name="deadline" defaultValue={task?.deadline ?? ""} /></label>
          <label className="label">Priority
            <select className="input" name="priority" defaultValue={task?.priority ?? "medium"}>
              <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
            </select>
          </label>
          <label className="label">Category
            <input className="input" name="category" list="categories" defaultValue={task?.category ?? "Personal"} maxLength={40} />
            <datalist id="categories">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
        </div>
        {error && <p role="alert" className="text-sm font-bold text-red-600">{error}</p>}
        <button className="btn w-full" disabled={busy}>Save task</button>
      </form>
    </Modal>
  );
}

export function TaskList({ list, store, empty, showDate = true }: { list: Task[]; store: TaskStore; empty: string; showDate?: boolean }) {
  if (store.loading) return <p className="py-4 text-sm text-muted">Gathering your tasks…</p>;
  if (!list.length) return <p className="py-6 text-center text-sm text-muted">{empty}</p>;
  return (
    <ul className="space-y-2">
      <AnimatePresence initial={false}>
        {list.map((t) => {
          const overdue = !t.completed && t.deadline && new Date(t.deadline) < new Date();
          return (
            <motion.li key={t.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -30 }}
              className="flex items-start gap-3 rounded-2xl border border-line p-3">
              <motion.button whileTap={{ scale: 0.75 }} onClick={() => store.toggle(t)} aria-pressed={t.completed}
                aria-label={t.completed ? `Mark ${t.title} as not done` : `Mark ${t.title} as done`}
                className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-accent ${t.completed ? "bg-accent text-accent-ink" : ""}`}>
                {t.completed && <motion.span initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }}><Check size={15} /></motion.span>}
              </motion.button>
              <div className="min-w-0 flex-1 break-words">
                <p className={`font-bold ${t.completed ? "line-through opacity-60" : ""}`}>{t.title}</p>
                {t.description && <p className="text-sm text-muted">{t.description}</p>}
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                  <span className={`rounded-full px-2 py-0.5 font-bold capitalize ${PRIORITY_STYLE[t.priority]}`}>{t.priority}</span>
                  <span className="rounded-full bg-soft px-2 py-0.5">{t.category}</span>
                  {showDate && <span>{pretty(t.date, { day: "numeric", month: "short" })}</span>}
                  {t.deadline && (
                    <span className={`flex items-center gap-1 ${overdue ? "font-bold text-red-600" : ""}`}>
                      <Clock size={12} />{overdue ? "Overdue: " : "Due "}{pretty(t.deadline.slice(0, 10), { day: "numeric", month: "short" })} {t.deadline.slice(11)}
                    </span>
                  )}
                </p>
              </div>
              <button onClick={() => store.edit(t)} aria-label={`Edit ${t.title}`} className="rounded-full p-2 hover:bg-soft"><Pencil size={16} /></button>
              <button onClick={() => store.remove(t)} aria-label={`Delete ${t.title}`} className="rounded-full p-2 hover:bg-soft"><Trash2 size={16} /></button>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
