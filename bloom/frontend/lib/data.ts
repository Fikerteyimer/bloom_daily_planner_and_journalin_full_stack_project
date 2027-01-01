export type Prefs = {
  theme: "light" | "dark";
  background: string;
  accent: string;
  appFont: "playfair" | "lora" | "dancing";
  journalColor: string;
  paperStyle: "lined" | "grid" | "dotted" | "plain" | "floral";
  decorTheme: "blossom" | "starlight" | "hearts";
  decorations: boolean;
  journalFont: "caveat" | "lora" | "nunito" | "dancing" | "playfair";
  textSize: number;
  autoLockMinutes: number;
  taskReminders: boolean;
  journalReminder: boolean;
  journalReminderTime: string;
};

export type User = {
  id: string; email: string; name: string; nickname: string; bio: string;
  avatar: string | null; preferences: Prefs; hasJournalPassword: boolean;
};

export type Priority = "low" | "medium" | "high";
export type Task = {
  id: string; title: string; description: string; date: string; deadline: string | null;
  priority: Priority; category: string; completed: boolean; completedAt: string | null;
};

export type Entry = { id: string; date: string; title: string; content: string; mood: Mood | null; updatedAt: string };

export const MOODS = {
  happy: { emoji: "🌞", label: "Happy" },
  grateful: { emoji: "🌷", label: "Grateful" },
  sad: { emoji: "🌧️", label: "Sad" },
  anxious: { emoji: "🌀", label: "Anxious" },
  excited: { emoji: "🎀", label: "Excited" },
  peaceful: { emoji: "🕊️", label: "Peaceful" },
  motivated: { emoji: "✨", label: "Motivated" },
} as const;
export type Mood = keyof typeof MOODS;

export const FONTS: Record<string, string> = {
  playfair: '"Playfair Display", Georgia, serif',
  lora: '"Lora", Georgia, serif',
  nunito: '"Nunito", system-ui, sans-serif',
  caveat: '"Caveat", cursive',
  dancing: '"Dancing Script", cursive',
};

export const SWATCHES = [
  ["Pastel pink", "#fde4ec"], ["Lavender", "#ece4fb"], ["Cream", "#fff8ef"], ["Blue", "#e2eefb"],
  ["Peach", "#ffe5d6"], ["Mint", "#e1f4ea"], ["Dusty rose", "#e9c6c9"], ["Midnight plum", "#2f2136"],
] as const;

/** Dark or light text, whichever reads better on any chosen colour. */
export function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.18 ? "#2b1a25" : "#ffffff";
}

// Dates are plain local "YYYY-MM-DD" strings, so time zones never move a day.
const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const fromIso = (s: string) => new Date(`${s}T12:00:00`);
export const addDays = (s: string, n: number) => {
  const d = fromIso(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const weekDays = (s: string) => {
  const monday = addDays(s, -((fromIso(s).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
};
export const pretty = (s: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) =>
  fromIso(s).toLocaleDateString("en-GB", opts);
export const percent = (tasks: Task[]) =>
  tasks.length ? Math.round((tasks.filter((t) => t.completed).length / tasks.length) * 100) : 0;
