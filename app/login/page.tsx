"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { createClient } from "../lib/supabase/client";

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));
  const initialError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setBusy(true);
    const supabase = createClient();

    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (signInError) {
        setError(signInError.message);
        return;
      }
      router.replace(nextPath);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-md py-4 sm:py-8">
      <div className="mb-6 text-center">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-rose-500 to-amber-500 text-3xl text-white shadow-md">
          <span className="font-han font-bold">粵</span>
        </div>
        <h1 className="text-3xl font-black tracking-tight text-stone-900 dark:text-stone-100">
          JyutPlay
        </h1>
        <p className="mt-1.5 text-sm text-stone-600 dark:text-stone-300">
          Sign in to learn everyday Cantonese and keep your progress, XP, and Passport Stamps
          synced across every device.
        </p>
      </div>

      <div className="rounded-3xl border-2 border-amber-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-4 text-center text-base font-extrabold text-stone-900 dark:text-stone-100">
          Sign In
        </h2>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          <div>
            <label
              htmlFor="email"
              className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              data-testid="auth-email-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              autoCapitalize="none"
              className="min-h-[46px] w-full rounded-xl border-2 border-stone-200 bg-stone-50 px-3.5 py-2.5 text-base outline-none focus:border-rose-400 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:focus:border-rose-400"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              data-testid="auth-password-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
              autoComplete="current-password"
              className="min-h-[46px] w-full rounded-xl border-2 border-stone-200 bg-stone-50 px-3.5 py-2.5 text-base outline-none focus:border-rose-400 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:focus:border-rose-400"
            />
          </div>

          {error ? (
            <p
              role="alert"
              data-testid="auth-error"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            data-testid="auth-submit-btn"
            className="min-h-[50px] w-full rounded-2xl border-b-4 border-rose-700 bg-rose-600 px-4 py-3 text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0 disabled:opacity-60"
          >
            {busy ? "Signing in…" : "Sign In ▶"}
          </button>
        </form>
      </div>

      <p className="mt-5 text-center text-xs text-stone-500 dark:text-stone-400">
        Private invite-only access for friends &amp; family.{" "}
        <Link href="/about" className="font-semibold underline">
          How JyutPlay works
        </Link>
      </p>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={<p className="py-12 text-center text-sm text-stone-500">Loading sign in…</p>}
    >
      <LoginForm />
    </Suspense>
  );
}
