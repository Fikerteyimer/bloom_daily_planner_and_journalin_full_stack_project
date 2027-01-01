"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import { api, ApiError } from "@/lib/api";
import { FONTS, inkOn, type Prefs, type User } from "@/lib/data";

type Auth = {
  user: User | null;
  loading: boolean;
  error: string;
  setUser: (u: User | null) => void;
  updateMe: (patch: Partial<Omit<User, "preferences">> & { preferences?: Partial<Prefs> }) => Promise<void>;
};
const AuthContext = createContext<Auth | null>(null);
export const useAuth = () => useContext(AuthContext)!;

export function Providers({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api<User>("/me")
      .then(setUser)
      .catch((e) => {
        if (!(e instanceof ApiError && e.status === 401)) setError(e.message);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const p = user?.preferences;
    root.dataset.theme = p?.theme ?? "light";
    root.style.setProperty("--user-bg", p?.background ?? "#fdf6f3");
    root.style.setProperty("--accent", p?.accent ?? "#c2607f");
    root.style.setProperty("--accent-ink", inkOn(p?.accent ?? "#c2607f"));
    root.style.setProperty("--heading", FONTS[p?.appFont ?? "playfair"]);
    // A custom background keeps its own readable text colour in light mode.
    const lightInk = p && p.theme === "light" && inkOn(p.background) === "#ffffff";
    for (const name of ["--ink", "--muted"]) {
      if (lightInk) root.style.setProperty(name, "#ffffff");
      else root.style.removeProperty(name);
    }
    if (lightInk) root.style.setProperty("--surface", `color-mix(in srgb, ${p.background} 85%, #ffffff)`);
    else root.style.removeProperty("--surface");
  }, [user]);

  const updateMe = useCallback<Auth["updateMe"]>(async (patch) => {
    setUser(await api<User>("/me", "PATCH", patch));
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, error, setUser, updateMe }}>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </AuthContext.Provider>
  );
}
