"use client";
import { useState } from "react";
import Link from "next/link";
import { api, message } from "@/lib/api";
import { useAuth } from "@/components/Providers";
import { useJournal } from "@/components/Journal";
import { ColorChoice, JournalStyle, Select, useSavePrefs } from "@/components/Style";

/** Centre-crops and shrinks a photo to a small square before upload. */
async function shrink(file: File) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const side = Math.min(image.width, image.height);
  canvas.getContext("2d")!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
  return canvas.toDataURL("image/jpeg", 0.85);
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="card space-y-4"><h2 className="text-xl font-bold">{title}</h2>{children}</section>;
}

/** A small form that reports success or the server's error. */
function Form({ action, submit, children }: { action: (f: Record<string, string>) => Promise<string>; submit: string; children: React.ReactNode }) {
  const [note, setNote] = useState("");
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      try {
        setNote(await action(Object.fromEntries(new FormData(form)) as Record<string, string>));
      } catch (err) {
        setNote(message(err));
      }
    }}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn">{submit}</button>
        <span role="status" className="text-sm font-bold text-accent-text">{note}</span>
      </div>
    </form>
  );
}

export default function SettingsPage() {
  const { user, updateMe, setUser } = useAuth();
  const { status, lock, setRecoveryCode, refresh, recoveryCode } = useJournal();
  const { save, error } = useSavePrefs();
  const [avatarError, setAvatarError] = useState("");
  const p = user!.preferences;

  async function toggleNotice(key: "taskReminders" | "journalReminder", on: boolean) {
    if (on && (!("Notification" in window) || (await Notification.requestPermission()) !== "granted")) {
      return alert("Notifications are blocked or unsupported in this browser.");
    }
    save({ [key]: on });
  }

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Settings</h1>
      {error && <p role="alert" className="card text-red-600">{error}</p>}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Section title="Profile">
          <div className="flex items-center gap-4">
            {user!.avatar ? <img src={user!.avatar} alt="Your profile" className="h-20 w-20 rounded-full object-cover" /> : <span className="grid h-20 w-20 place-items-center rounded-full bg-soft text-2xl font-bold">{user!.name[0]}</span>}
            <div className="space-y-1">
              <input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Profile picture" className="w-full text-sm"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try { await updateMe({ avatar: await shrink(file) }); setAvatarError(""); }
                  catch { setAvatarError("That picture could not be used. Try a JPG or PNG."); }
                }} />
              {user!.avatar && <button className="text-sm underline" onClick={() => updateMe({ avatar: null })}>Remove picture</button>}
              {avatarError && <p role="alert" className="text-sm text-red-600">{avatarError}</p>}
            </div>
          </div>
          <Form submit="Save profile" action={async (f) => { await updateMe(f); return "Saved ✓"; }}>
            <label className="label">Name<input className="input" name="name" defaultValue={user!.name} required maxLength={60} /></label>
            <label className="label">Greet me as<input className="input" name="nickname" defaultValue={user!.nickname} required maxLength={30} /></label>
            <label className="label">About me<textarea className="input" name="bio" defaultValue={user!.bio} maxLength={300} rows={3} /></label>
            <p className="text-sm text-muted">Signed in as {user!.email}</p>
          </Form>
        </Section>

        <Section title="Appearance">
          <div className="flex gap-2">
            {(["light", "dark"] as const).map((t) => <button key={t} className="chip capitalize" aria-pressed={p.theme === t} onClick={() => save({ theme: t })}>{t} theme</button>)}
          </div>
          <ColorChoice label="Background colour" value={p.background} onChange={(background) => save({ background })} />
          <ColorChoice label="Accent colour" value={p.accent} onChange={(accent) => save({ accent })} />
          <div className="flex flex-wrap gap-2">
            {[["Rose", "#c2607f"], ["Violet", "#7c5cbf"], ["Berry", "#9d3b6a"], ["Sage", "#4f7d65"], ["Ocean", "#3d6f9e"]].map(([name, hex]) => (
              <button key={hex} className="chip" onClick={() => save({ accent: hex })}><span style={{ color: hex }}>●</span> {name} accent</button>
            ))}
          </div>
          <Select label="Heading font" value={p.appFont} onChange={(appFont) => save({ appFont })}
            options={{ playfair: "Playfair (elegant)", lora: "Lora (classic)", dancing: "Dancing Script (flowing)" }} />
        </Section>

        <Section title="Journal style"><JournalStyle /></Section>

        <Section title="Journal security">
          <Select label="Auto-lock after inactivity" value={String(p.autoLockMinutes)} onChange={(v) => save({ autoLockMinutes: Number(v) })}
            options={{ "1": "1 minute", "5": "5 minutes", "10": "10 minutes", "15": "15 minutes", "30": "30 minutes", "60": "60 minutes" }} />
          {recoveryCode ? (
            <div className="rounded-2xl bg-soft p-3">
              <p className="text-sm">New recovery code. Save it now, it is shown once:</p>
              <p className="select-all font-mono text-lg font-bold">{recoveryCode}</p>
              <button className="text-sm underline" onClick={() => setRecoveryCode("")}>I have saved it</button>
            </div>
          ) : null}
          {status?.configured ? (
            <Form submit="Change journal password" action={async (f) => {
              if (f.next !== f.repeat) return "The new passwords do not match.";
              await lock(); // save any draft before the password changes
              const r = await api<{ recoveryCode: string }>("/journal/change-password", "POST", { current: f.current, next: f.next });
              setRecoveryCode(r.recoveryCode);
              await refresh();
              return "Changed. Your journal is now locked.";
            }}>
              <label className="label">Current journal password<input className="input" type="password" name="current" required autoComplete="off" /></label>
              <label className="label">New journal password<input className="input" type="password" name="next" required minLength={4} autoComplete="off" /></label>
              <label className="label">Repeat new password<input className="input" type="password" name="repeat" required autoComplete="off" /></label>
            </Form>
          ) : <Link href="/journal" className="btn btn-soft">Create a journal password</Link>}
          {status?.unlocked && <button className="btn btn-soft" onClick={lock}>Lock journal now</button>}
          {status?.configured && <p className="text-sm text-muted">Forgot it? Lock the journal, then choose “Forgot password?”.</p>}
        </Section>

        <Section title="Notifications">
          <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={p.taskReminders} onChange={(e) => toggleNotice("taskReminders", e.target.checked)} />Remind me 15 minutes before a deadline</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={p.journalReminder} onChange={(e) => toggleNotice("journalReminder", e.target.checked)} />Daily journaling reminder</label>
          <label className="label">Journal reminder time<input className="input" type="time" value={p.journalReminderTime} onChange={(e) => e.target.value && save({ journalReminderTime: e.target.value })} /></label>
          <p className="text-sm text-muted">Reminders appear while Bloom Diary is open in your browser.</p>
        </Section>

        <Section title="Account password">
          <Form submit="Change account password" action={async (f) => {
            await api("/me/password", "POST", f);
            return "Password changed. Other devices were signed out.";
          }}>
            <label className="label">Current password<input className="input" type="password" name="current" required autoComplete="current-password" /></label>
            <label className="label">New password<input className="input" type="password" name="next" required minLength={8} maxLength={72} autoComplete="new-password" /></label>
          </Form>
          <button className="btn btn-soft" onClick={async () => { await api("/auth/logout", "POST").catch(() => {}); setUser(null); }}>Sign out</button>
        </Section>
      </div>
    </div>
  );
}
