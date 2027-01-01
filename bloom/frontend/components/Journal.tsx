"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { KeyRound, LockKeyhole } from "lucide-react";
import { api, ApiError, message } from "@/lib/api";
import type { Entry } from "@/lib/data";
import { useAuth } from "./Providers";
import { Flower } from "./ui";

type Status = { configured: boolean; unlocked: boolean };
type Journal = {
  status: Status | null;
  entries: Entry[];
  setEntries: React.Dispatch<React.SetStateAction<Entry[]>>;
  refresh: () => Promise<void>;
  lock: () => Promise<void>;
  /** The open editor registers here so its draft is saved before locking. */
  beforeLock: React.RefObject<(() => Promise<void>) | null>;
  /** Wrap journal requests so an expired unlock shows the lock screen. */
  guarded: <T>(request: Promise<T>) => Promise<T>;
  recoveryCode: string;
  setRecoveryCode: (code: string) => void;
};
const JournalContext = createContext<Journal | null>(null);
export const useJournal = () => useContext(JournalContext)!;

const ACTIVITY_KEY = "bloom-last-activity"; // shared between tabs
const markActivity = () => {
  try { localStorage.setItem(ACTIVITY_KEY, String(Date.now())); } catch {}
};
const readActivity = (fallback: number) => {
  try { return Math.max(fallback, Number(localStorage.getItem(ACTIVITY_KEY)) || 0); } catch { return fallback; }
};

export function JournalProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [status, setStatus] = useState<Status | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [recoveryCode, setRecoveryCode] = useState("");
  const beforeLock = useRef<(() => Promise<void>) | null>(null);
  const minutes = user!.preferences.autoLockMinutes;

  const showLocked = useCallback(() => {
    setEntries([]); // drop decrypted text from memory
    setStatus((s) => s && { ...s, unlocked: false });
  }, []);

  const guarded = useCallback(async <T,>(request: Promise<T>) => {
    try {
      return await request;
    } catch (e) {
      if (e instanceof ApiError && e.status === 423) showLocked();
      throw e;
    }
  }, [showLocked]);

  const refresh = useCallback(async () => {
    const next = await api<Status>("/journal/status");
    setEntries(next.unlocked ? await guarded(api<Entry[]>("/journal/entries")) : []);
    setStatus(next);
  }, [guarded]);

  const lock = useCallback(async () => {
    await beforeLock.current?.().catch(() => {});
    showLocked();
    await api("/journal/lock", "POST").catch(() => {});
  }, [showLocked]);

  useEffect(() => { refresh().catch(() => setStatus({ configured: false, unlocked: false })); }, [refresh]);

  const unlocked = status?.unlocked;
  useEffect(() => {
    if (!unlocked) return;
    let last = Date.now();
    let touched = Date.now();
    let locking = false;
    markActivity();
    const idleFor = () => Date.now() - readActivity(last);
    const onActivity = () => {
      if (idleFor() >= minutes * 60_000) return void check();
      last = Date.now();
      markActivity();
      if (Date.now() - touched > 30_000) {
        touched = Date.now();
        guarded(api("/journal/touch", "POST")).catch(() => {});
      }
    };
    const check = () => {
      if (!locking && idleFor() >= minutes * 60_000) {
        locking = true;
        lock();
      }
    };
    const events = ["pointerdown", "pointermove", "keydown", "scroll", "touchstart"];
    events.forEach((name) => window.addEventListener(name, onActivity, { passive: true }));
    document.addEventListener("visibilitychange", check);
    const timer = setInterval(check, 5_000);
    return () => {
      events.forEach((name) => window.removeEventListener(name, onActivity));
      document.removeEventListener("visibilitychange", check);
      clearInterval(timer);
    };
  }, [unlocked, minutes, lock, guarded]);

  return (
    <JournalContext.Provider value={{ status, entries, setEntries, refresh, lock, beforeLock, guarded, recoveryCode, setRecoveryCode }}>
      {children}
    </JournalContext.Provider>
  );
}

type Mode = "unlock" | "reset" | "erase";

/** Renders its children only once the server says the diary is open. */
export function JournalGate({ children }: { children: React.ReactNode }) {
  const { status, refresh, recoveryCode, setRecoveryCode } = useJournal();
  const [mode, setMode] = useState<Mode>("unlock");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (recoveryCode) {
    return (
      <Cover title="Keep this recovery code">
        <p className="text-sm text-muted">It is shown only once. You need it, with your account password, if you forget your journal password.</p>
        <p className="my-4 select-all rounded-xl bg-soft p-3 font-mono text-lg font-bold" data-testid="recovery">{recoveryCode}</p>
        <button className="btn w-full" onClick={() => setRecoveryCode("")}>I have saved it</button>
      </Cover>
    );
  }
  if (!status) return <p className="p-10 text-center text-muted">Opening your diary…</p>;
  if (status.unlocked) return <>{children}</>;

  const setup = !status.configured;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setError("");
    if ((setup || mode === "reset") && form.password !== form.repeat) return setError("The two passwords do not match.");
    setBusy(true);
    try {
      if (setup) {
        const r = await api<{ recoveryCode: string }>("/journal/setup", "POST", { password: form.password });
        setRecoveryCode(r.recoveryCode);
      } else if (mode === "unlock") {
        await api("/journal/unlock", "POST", { password: form.password });
      } else if (mode === "reset") {
        const r = await api<{ recoveryCode: string }>("/journal/reset", "POST", {
          accountPassword: form.accountPassword, recoveryCode: form.code, next: form.password,
        });
        setRecoveryCode(r.recoveryCode);
      } else {
        await api("/journal/erase", "POST", { accountPassword: form.accountPassword, confirm: form.confirm });
      }
      setMode("unlock");
      await refresh();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  const title = setup ? "Create your journal password" : mode === "unlock" ? "Your diary is locked" : mode === "reset" ? "Reset journal password" : "Erase journal and start over";

  return (
    <Cover title={title}>
      <form key={setup ? "setup" : mode} onSubmit={submit} className="space-y-3 text-left">
        {(mode === "reset" || mode === "erase") && !setup && (
          <label className="label">Account password<input className="input" name="accountPassword" type="password" required autoComplete="current-password" /></label>
        )}
        {mode === "reset" && !setup && <label className="label">Recovery code<input className="input" name="code" required autoComplete="off" /></label>}
        {(setup || mode !== "erase") && (
          <label className="label">{mode === "reset" ? "New journal password or PIN" : "Journal password or PIN"}
            <input className="input" name="password" type="password" minLength={setup || mode === "reset" ? 4 : 1} maxLength={72} required autoComplete="off" />
          </label>
        )}
        {(setup || mode === "reset") && <label className="label">Repeat it<input className="input" name="repeat" type="password" required autoComplete="off" /></label>}
        {mode === "erase" && !setup && (
          <>
            <p className="text-sm">This permanently deletes every journal entry. Type <b>ERASE</b> to confirm.</p>
            <input className="input" name="confirm" aria-label="Type ERASE" required pattern="ERASE" />
          </>
        )}
        {error && <p role="alert" className="text-sm font-bold text-red-600">{error}</p>}
        <button className="btn w-full" disabled={busy}>
          <KeyRound size={17} />{setup ? "Create password" : mode === "unlock" ? "Open my diary" : mode === "reset" ? "Reset password" : "Erase forever"}
        </button>
      </form>
      {!setup && (
        <div className="mt-4 flex flex-col items-center gap-1 text-sm text-accent-text">
          {mode === "unlock" && <button className="underline" onClick={() => { setMode("reset"); setError(""); }}>Forgot password?</button>}
          {mode === "reset" && <button className="underline" onClick={() => { setMode("erase"); setError(""); }}>I lost my recovery code too</button>}
          {mode !== "unlock" && <button className="underline" onClick={() => { setMode("unlock"); setError(""); }}>Back</button>}
        </div>
      )}
    </Cover>
  );
}

function Cover({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <motion.section initial={{ opacity: 0, rotateY: -20 }} animate={{ opacity: 1, rotateY: 0 }} transition={{ duration: 0.6 }}
      style={{ transformPerspective: 1200 }} className="card relative mx-auto max-w-md overflow-hidden !p-8 text-center">
      <Flower className="absolute -left-6 -top-6 h-24 w-24 opacity-40" />
      <Flower className="absolute -bottom-7 -right-5 h-24 w-24 opacity-30" />
      <LockKeyhole className="mx-auto mb-3 text-accent-text" size={34} />
      <h1 className="mb-4 text-2xl font-bold">{title}</h1>
      <div className="relative">{children}</div>
    </motion.section>
  );
}
