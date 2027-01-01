"use client";
import { useEffect, useState } from "react";
import { message } from "@/lib/api";
import { SWATCHES, type Prefs } from "@/lib/data";
import { useAuth } from "./Providers";

export function useSavePrefs() {
  const { updateMe } = useAuth();
  const [error, setError] = useState("");
  const save = (preferences: Partial<Prefs>) =>
    updateMe({ preferences }).then(() => setError("")).catch((e) => setError(message(e)));
  return { save, error };
}

export function ColorChoice({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  // Dragging the picker fires many times a second, so save once it settles.
  useEffect(() => {
    if (draft === value) return;
    const timer = setTimeout(() => onChange(draft), 350);
    return () => clearTimeout(timer);
  }, [draft, value, onChange]);

  return (
    <fieldset>
      <legend className="label mb-1">{label}</legend>
      <div className="flex flex-wrap items-center gap-2">
        {SWATCHES.map(([name, hex]) => (
          <button key={hex} type="button" title={name} aria-label={`${label}: ${name}`} aria-pressed={value === hex}
            onClick={() => onChange(hex)} style={{ background: hex }}
            className={`h-8 w-8 rounded-full border border-line transition hover:scale-110 ${value === hex ? "ring-2 ring-accent ring-offset-2" : ""}`} />
        ))}
        <input type="color" aria-label={`${label}: any colour`} value={draft} onChange={(e) => setDraft(e.target.value)} className="h-9 w-12 cursor-pointer rounded-lg" />
      </div>
    </fieldset>
  );
}

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Record<T, string>; onChange: (v: T) => void }) {
  return (
    <label className="label">{label}
      <select className="input" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v as string}</option>)}
      </select>
    </label>
  );
}

export function JournalStyle() {
  const prefs = useAuth().user!.preferences;
  const { save, error } = useSavePrefs();
  const [size, setSize] = useState(prefs.textSize);

  return (
    <div className="space-y-4">
      <ColorChoice label="Page colour" value={prefs.journalColor} onChange={(journalColor) => save({ journalColor })} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Select label="Paper" value={prefs.paperStyle} onChange={(paperStyle) => save({ paperStyle })}
          options={{ lined: "Lined", grid: "Grid", dotted: "Dotted", plain: "Plain", floral: "Floral" }} />
        <Select label="Decorations theme" value={prefs.decorTheme} onChange={(decorTheme) => save({ decorTheme })}
          options={{ blossom: "Blossoms", starlight: "Starlight", hearts: "Hearts" }} />
        <Select label="Writing font" value={prefs.journalFont} onChange={(journalFont) => save({ journalFont })}
          options={{ caveat: "Handwritten", dancing: "Script", lora: "Classic serif", playfair: "Elegant serif", nunito: "Soft sans" }} />
      </div>
      <label className="label">Text size: {size}px
        <input type="range" min={14} max={30} value={size} className="block w-full accent-[var(--accent)]"
          onChange={(e) => setSize(Number(e.target.value))}
          onPointerUp={() => save({ textSize: size })} onKeyUp={() => save({ textSize: size })} />
      </label>
      <label className="flex items-center gap-2 text-sm font-bold">
        <input type="checkbox" checked={prefs.decorations} onChange={(e) => save({ decorations: e.target.checked })} className="h-5 w-5 accent-[var(--accent)]" />
        Show decorative flowers and stars
      </label>
      {error && <p role="alert" className="text-sm font-bold text-red-600">{error}</p>}
    </div>
  );
}
