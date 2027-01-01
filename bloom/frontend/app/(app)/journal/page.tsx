"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Lock, Palette, Plus, Save, Trash2 } from "lucide-react";
import { api, message } from "@/lib/api";
import { FONTS, inkOn, MOODS, pretty, today, type Entry, type Mood } from "@/lib/data";
import { useAuth } from "@/components/Providers";
import { JournalGate, useJournal } from "@/components/Journal";
import { JournalStyle } from "@/components/Style";
import { Modal, Ornament } from "@/components/ui";

type Sheet = { key: string; entry: Entry | null; date: string };
const blank = (date = today()): Sheet => ({ key: `new-${Date.now()}`, entry: null, date });

function Diary() {
  const params = useSearchParams();
  const { entries, lock } = useJournal();
  const [sheet, setSheet] = useState<Sheet>(() => {
    const found = entries.find((e) => e.id === params.get("entry"));
    if (found) return { key: found.id, entry: found, date: found.date };
    const date = params.get("date");
    return blank(date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today());
  });
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<string[] | null>(null);
  const [styling, setStyling] = useState(false);

  // Search runs on the server, which is the only place entries can be decrypted.
  useEffect(() => {
    if (!query.trim()) return setMatches(null);
    let stale = false;
    const timer = setTimeout(() => {
      api<Entry[]>(`/journal/entries?q=${encodeURIComponent(query.trim())}`)
        .then((list) => { if (!stale) setMatches(list.map((e) => e.id)); })
        .catch(() => {});
    }, 250);
    return () => { stale = true; clearTimeout(timer); };
  }, [query, entries]);

  const list = matches ? entries.filter((e) => matches.includes(e.id)) : entries;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-3xl font-bold">My Journal</h1>
        <button className="btn" onClick={() => setSheet(blank())}><Plus size={17} />New entry</button>
        <button className="btn btn-soft" onClick={() => setStyling(true)}><Palette size={17} />Style</button>
        <button className="btn btn-soft" onClick={lock}><Lock size={17} />Lock</button>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[15rem_1fr]">
        <aside className="card order-2 lg:order-1">
          <input className="input mb-3" type="search" placeholder="Search entries" aria-label="Search entries" value={query} onChange={(e) => setQuery(e.target.value)} />
          <ul className="max-h-[65dvh] space-y-1 overflow-y-auto">
            {list.map((e) => (
              <li key={e.id}>
                <button onClick={() => setSheet({ key: e.id, entry: e, date: e.date })}
                  className={`w-full rounded-xl px-3 py-2 text-left hover:bg-soft ${sheet.entry?.id === e.id ? "bg-soft" : ""}`}>
                  <span className="block text-xs text-accent-text">{pretty(e.date, { day: "numeric", month: "short", year: "numeric" })}</span>
                  <span className="block truncate font-bold">{e.mood && MOODS[e.mood].emoji} {e.title}</span>
                </button>
              </li>
            ))}
            {!list.length && <li className="py-3 text-center text-sm text-muted">{query ? "No pages match." : "Your pages will appear here."}</li>}
          </ul>
        </aside>
        <div className="order-1 min-w-0 lg:order-2">
          <AnimatePresence mode="wait">
            <Editor key={sheet.key} sheet={sheet}
              onSaved={(entry) => setSheet((s) => (s.key === sheet.key ? { ...s, entry } : s))}
              onDeleted={() => setSheet(blank())} />
          </AnimatePresence>
        </div>
      </div>
      <Modal open={styling} title="Make this diary yours" onClose={() => setStyling(false)}><JournalStyle /></Modal>
    </div>
  );
}

function Editor({ sheet, onSaved, onDeleted }: { sheet: Sheet; onSaved: (e: Entry) => void; onDeleted: () => void }) {
  const prefs = useAuth().user!.preferences;
  const { setEntries, beforeLock, guarded } = useJournal();
  const [draft, setDraft] = useState({
    date: sheet.entry?.date ?? sheet.date,
    title: sheet.entry?.title ?? "",
    content: sheet.entry?.content ?? "",
    mood: sheet.entry?.mood ?? (null as Mood | null),
  });
  const [note, setNote] = useState("");
  const latest = useRef(draft);
  const dirty = useRef(false);
  const id = useRef(sheet.entry?.id);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const change = (patch: Partial<typeof draft>) => {
    latest.current = { ...latest.current, ...patch };
    dirty.current = true;
    setDraft(latest.current);
    setNote("Unsaved changes");
  };

  // Saves run one after another, so a new entry is never created twice.
  const save = useCallback(() => {
    const next = queue.current.catch(() => {}).then(async () => {
      if (!dirty.current) return;
      const body = { ...latest.current, title: latest.current.title.trim() || "Untitled" };
      dirty.current = false;
      try {
        const saved = await guarded(api<Entry>(id.current ? `/journal/entries/${id.current}` : "/journal/entries", id.current ? "PUT" : "POST", body));
        id.current = saved.id;
        setEntries((all) => [saved, ...all.filter((e) => e.id !== saved.id)].sort((a, b) => b.date.localeCompare(a.date)));
        setNote("Saved ✓");
        onSaved(saved);
      } catch (e) {
        dirty.current = true;
        setNote(message(e));
        throw e;
      }
    });
    queue.current = next;
    return next;
  }, [guarded, setEntries, onSaved]);

  const saveRef = useRef(save);
  saveRef.current = save;

  // Turning the page, leaving, or auto-locking keeps what you wrote.
  useEffect(() => {
    beforeLock.current = () => saveRef.current();
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      beforeLock.current = null;
      saveRef.current().catch(() => {});
    };
  }, [beforeLock]);

  async function remove() {
    if (!confirm("Tear out this page? This cannot be undone.")) return;
    dirty.current = false;
    try {
      await queue.current.catch(() => {});
      if (id.current) await guarded(api(`/journal/entries/${id.current}`, "DELETE"));
      setEntries((all) => all.filter((e) => e.id !== id.current));
      onDeleted();
    } catch (e) {
      setNote(message(e));
    }
  }

  const lineHeight = Math.round(prefs.textSize * 1.65);
  const style = {
    "--paper": prefs.journalColor,
    "--paper-ink": inkOn(prefs.journalColor),
    "--lh": `${lineHeight}px`,
    transformPerspective: 1400,
    transformOrigin: "left center",
  } as React.CSSProperties;

  return (
    <motion.article data-testid="diary-page" style={style}
      initial={{ opacity: 0, rotateY: -18 }} animate={{ opacity: 1, rotateY: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.35 }}
      className="relative overflow-hidden rounded-r-3xl rounded-l-lg border border-line p-5 shadow-xl sm:p-8 sm:pl-12"
    >
      <div className="paper absolute inset-0" />
      <div className="absolute inset-y-0 left-0 w-5 bg-gradient-to-r from-black/20 to-transparent" />
      {prefs.decorations && (
        <>
          <Ornament theme={prefs.decorTheme} className="absolute -right-4 -top-4 h-20 w-20 opacity-70" />
          <Ornament theme={prefs.decorTheme} className="absolute bottom-3 right-4 h-9 w-9 opacity-60" />
          <Ornament theme="starlight" className="absolute right-20 top-5 h-4 w-4 opacity-70" />
        </>
      )}
      <div className="relative space-y-3" style={{ color: "var(--paper-ink)" }}>
        <div className="flex flex-wrap items-center justify-between gap-2 pr-16">
          <p className="heading text-lg">{pretty(draft.date)}</p>
          <input type="date" aria-label="Entry date" value={draft.date} onChange={(e) => e.target.value && change({ date: e.target.value })}
            className="rounded-lg bg-transparent text-sm" style={{ colorScheme: inkOn(prefs.journalColor) === "#ffffff" ? "dark" : "light" }} />
        </div>
        <input aria-label="Entry title" placeholder="Give this page a title…" value={draft.title} maxLength={140}
          onChange={(e) => change({ title: e.target.value })}
          className="heading w-full border-b border-current/25 bg-transparent py-1 text-2xl font-bold placeholder:text-current/50" />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mood">
          {Object.entries(MOODS).map(([key, m]) => (
            <button key={key} aria-pressed={draft.mood === key} onClick={() => change({ mood: draft.mood === key ? null : (key as Mood) })}
              className={`rounded-full border border-current/25 px-2.5 py-1 text-xs font-bold ${draft.mood === key ? "bg-current/20 ring-2 ring-current" : ""}`}>
              {m.emoji} {m.label}
            </button>
          ))}
        </div>
        <textarea aria-label="Journal entry" placeholder="Dear diary…" value={draft.content} maxLength={50000}
          onChange={(e) => change({ content: e.target.value })}
          className={`paper paper-${prefs.paperStyle} block min-h-[50dvh] w-full resize-y border-0 px-1 placeholder:text-current/50`}
          style={{ fontFamily: FONTS[prefs.journalFont], fontSize: prefs.textSize, lineHeight: `${lineHeight}px`, backgroundAttachment: "local" }} />
        <div className="flex flex-wrap items-center gap-2 pr-10">
          <button className="btn" onClick={() => save().catch(() => {})}><Save size={16} />Save</button>
          <button className="btn btn-soft !text-current" onClick={remove}><Trash2 size={16} />Delete</button>
          <span role="status" className="text-sm">{note}</span>
        </div>
      </div>
    </motion.article>
  );
}

export default function Page() {
  return <Suspense><JournalGate><Diary /></JournalGate></Suspense>;
}
