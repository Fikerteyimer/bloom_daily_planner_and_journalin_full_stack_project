"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { api, message } from "@/lib/api";
import type { User } from "@/lib/data";
import { useAuth } from "@/components/Providers";
import { FloatingDecor, Flower } from "@/components/ui";

export default function Login() {
  const router = useRouter();
  const { user, setUser, error: serverError } = useAuth();
  const [register, setRegister] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (user) router.replace("/"); }, [user, router]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    try {
      setUser(await api<User>(register ? "/auth/register" : "/auth/login", "POST", body));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <FloatingDecor />
      <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} className="card relative w-full max-w-md !p-8">
        <Flower className="mx-auto h-16 w-16" />
        <h1 className="mt-2 text-center text-3xl font-bold">Bloom Diary</h1>
        <p className="mb-6 text-center text-sm text-muted">Plan your days, write your heart out.</p>
        <form onSubmit={submit} className="space-y-3">
          {register && <label className="label">Your name<input className="input" name="name" required maxLength={60} autoComplete="name" /></label>}
          <label className="label">Email<input className="input" name="email" type="email" required autoComplete="email" /></label>
          <label className="label">Password
            <input className="input" name="password" type="password" required minLength={register ? 8 : 1} maxLength={72} autoComplete={register ? "new-password" : "current-password"} />
          </label>
          {(error || serverError) && <p role="alert" className="text-sm font-bold text-red-600">{error || serverError}</p>}
          <button className="btn w-full" disabled={busy}>{register ? "Create my diary" : "Sign in"}</button>
        </form>
        <button className="mt-4 w-full text-sm text-accent-text underline" onClick={() => { setRegister(!register); setError(""); }}>
          {register ? "I already have an account" : "New here? Create an account"}
        </button>
      </motion.div>
    </main>
  );
}
