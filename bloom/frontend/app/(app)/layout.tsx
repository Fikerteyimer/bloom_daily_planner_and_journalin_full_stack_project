"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookHeart, CalendarDays, Heart, Home, ListChecks, PanelLeftClose, PanelLeftOpen, Settings } from "lucide-react";
import { api } from "@/lib/api";
import { today, type Task } from "@/lib/data";
import { useAuth } from "@/components/Providers";
import { JournalProvider } from "@/components/Journal";
import { FloatingDecor, Flower } from "@/components/ui";

const NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/journal", label: "My Journal", short: "Journal", icon: BookHeart },
  { href: "/planner", label: "Daily Planner", short: "Planner", icon: ListChecks },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/memories", label: "My Memories", short: "Memories", icon: Heart },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** Browser notifications while the app is open. */
function useReminders() {
  const { user } = useAuth();
  const prefs = user?.preferences;
  useEffect(() => {
    if (!prefs || !(prefs.taskReminders || prefs.journalReminder)) return;
    const once = (key: string, text: string) => {
      try {
        if (localStorage.getItem(key)) return;
        localStorage.setItem(key, "1");
        new Notification("Bloom Diary", { body: text });
      } catch {}
    };
    const check = async () => {
      if (!("Notification" in window) || Notification.permission !== "granted") return;
      const now = new Date();
      if (prefs.journalReminder && now.toTimeString().slice(0, 5) >= prefs.journalReminderTime) {
        once(`bloom-journal-${user!.id}-${today()}`, "A quiet moment for your diary? ✿");
      }
      if (prefs.taskReminders) {
        const tasks = await api<Task[]>("/tasks?status=pending").catch(() => []);
        for (const t of tasks) {
          if (!t.deadline) continue;
          const left = new Date(t.deadline).getTime() - now.getTime();
          if (left > 0 && left <= 15 * 60_000) once(`bloom-task-${t.id}-${t.deadline}`, `Due soon: ${t.title}`);
        }
      }
    };
    check();
    const timer = setInterval(check, 60_000);
    return () => clearInterval(timer);
  }, [prefs, user]);
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, setUser, error } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  useReminders();

  useEffect(() => { if (!loading && !user) router.replace("/login"); }, [loading, user, router]);
  useEffect(() => {
    try { setCollapsed(localStorage.getItem("bloom-collapsed") === "1"); } catch {}
  }, []);

  if (error) return <p role="alert" className="p-10 text-center">{error}</p>;
  if (!user) return <p className="p-10 text-center text-muted">Blooming…</p>;

  const toggle = () => {
    setCollapsed(!collapsed);
    try { localStorage.setItem("bloom-collapsed", collapsed ? "0" : "1"); } catch {}
  };

  return (
    <JournalProvider key={user.id}>
      <FloatingDecor />
      <div className="relative flex min-h-dvh">
        <aside className={`card sticky top-3 m-3 mr-0 hidden h-[calc(100dvh-1.5rem)] shrink-0 flex-col gap-1 !p-3 transition-all md:flex ${collapsed ? "w-[4.75rem]" : "w-60"}`}>
          <div className="mb-3 flex items-center gap-2 px-1">
            {!collapsed && <><Flower className="h-8 w-8" /><span className="heading flex-1 text-lg font-bold">Bloom Diary</span></>}
            <button onClick={toggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} className="mx-auto rounded-full p-2 hover:bg-soft">
              {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </button>
          </div>
          <nav className="flex flex-col gap-1">
            {NAV.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} title={label} aria-label={label} aria-current={path === href ? "page" : undefined}
                className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 font-bold transition hover:bg-soft ${path === href ? "bg-soft text-accent-text" : ""} ${collapsed ? "justify-center" : ""}`}>
                <Icon size={20} />{!collapsed && label}
              </Link>
            ))}
          </nav>
          <div className="mt-auto flex items-center gap-2 px-1">
            {user.avatar
              ? <img src={user.avatar} alt="" className="h-10 w-10 rounded-full object-cover" />
              : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-soft font-bold">{user.name[0]}</span>}
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{user.name}</p>
                <button className="text-xs text-accent-text underline"
                  onClick={async () => { await api("/auth/logout", "POST").catch(() => {}); setUser(null); }}>Sign out</button>
              </div>
            )}
          </div>
        </aside>

        <main className="mx-auto w-full min-w-0 max-w-6xl p-4 pb-24 md:p-6">{children}</main>

        <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
          {NAV.map(({ href, label, short, icon: Icon }) => (
            <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 py-2 text-[10px] font-bold ${path === href ? "text-accent-text" : "text-muted"}`}>
              <Icon size={20} />{short ?? label}
            </Link>
          ))}
        </nav>
      </div>
    </JournalProvider>
  );
}
