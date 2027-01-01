"use client";
import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

export function Flower({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={`pointer-events-none ${className}`} aria-hidden="true">
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="50" cy="27" rx="15" ry="22" fill="#f3a9c1" opacity="0.85" transform={`rotate(${a} 50 50)`} />
      ))}
      <circle cx="50" cy="50" r="11" fill="#ffd98e" />
    </svg>
  );
}

const SHAPES = {
  blossom: null,
  starlight: "M12 1l2.6 7.6L23 9l-6.4 5 2.3 8-6.9-4.6L5.1 22l2.3-8L1 9l8.4-.4z",
  hearts: "M12 21C-6 10 5-3 12 6c7-9 18 4 0 15z",
};

export function Ornament({ theme = "blossom", className = "" }: { theme?: keyof typeof SHAPES; className?: string }) {
  const path = SHAPES[theme];
  if (!path) return <Flower className={className} />;
  return (
    <svg viewBox="0 0 24 24" className={`pointer-events-none ${className}`} aria-hidden="true">
      <path d={path} fill={theme === "hearts" ? "#ee8fae" : "#e9bd5b"} />
    </svg>
  );
}

const SPOTS = [
  { top: "9%", left: "88%", size: 20, theme: "starlight" },
  { top: "38%", left: "96%", size: 30, theme: "blossom" },
  { top: "72%", left: "92%", size: 14, theme: "starlight" },
  { top: "90%", left: "40%", size: 26, theme: "blossom" },
  { top: "3%", left: "52%", size: 12, theme: "starlight" },
] as const;

export function FloatingDecor() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      {SPOTS.map((s, i) => (
        <motion.div key={i} className="absolute opacity-50" style={{ top: s.top, left: s.left, width: s.size, height: s.size }}
          animate={{ y: [0, -12, 0], rotate: [0, 14, 0], scale: [1, 1.1, 1] }}
          transition={{ duration: 6 + i, repeat: Infinity, ease: "easeInOut" }}>
          <Ornament theme={s.theme} className="h-full w-full" />
        </motion.div>
      ))}
    </div>
  );
}

export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("input, textarea")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus();
    };
    // Only re-run when the dialog opens or closes, not on every parent render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 backdrop-blur-sm sm:items-center"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
          <motion.div ref={panel} role="dialog" aria-modal="true" aria-label={title}
            className="card max-h-[90dvh] w-full max-w-lg overflow-y-auto !bg-surface"
            initial={{ y: 40, scale: 0.96 }} animate={{ y: 0, scale: 1 }} exit={{ y: 30, opacity: 0 }}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="rounded-full p-2 hover:bg-soft"><X size={20} /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm font-bold"><span>{label}</span><span className="text-accent-text">{value}%</span></div>
      <div className="h-3 overflow-hidden rounded-full bg-soft" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <motion.div className="h-full rounded-full bg-accent" initial={{ width: 0 }} animate={{ width: `${value}%` }} transition={{ duration: 0.7 }} />
      </div>
    </div>
  );
}
