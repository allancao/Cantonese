"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { createClient } from "../lib/supabase/client";

type AuthTab = "signin" | "signup";

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));
  const initialError = searchParams.get("error");

  const [tab, setTab] = useState<AuthTab>("signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Please enter your email and password.");
      return;
    }
    if (tab === "signup" && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setBusy(true);
    const supabase = createClient();

    try {
      if (tab === "signin") {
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
      } else {
        const cleanName = displayName.trim() || trimmedEmail.split("@")[0] || "Learner";
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
            data: { display_name: cleanName },
          },
        });
        if (signUpError) {
          setError(signUpError.message);
          return;
        }
        if (data.session) {
          // Immediately signed in (e.g. if email auto-confirm is on)
          await supabase.from("user_stats").upsert(
            {
              user_id: data.user?.id,
              display_name: cleanName,
              avatar: "🧋",
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" }
          );
          router.replace(nextPath);
          router.refresh();
        } else {
          setNotice(
            `Check ${trimmedEmail} for a confirmation link to activate your account and sync your progress!`
          );
        }
      }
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
        <div
          className="mb-5 flex gap-1 rounded-xl border border-stone-200/80 bg-stone-100/90 p-1 text-xs dark:border-slate-800 dark:bg-slate-950"
          role="tablist"
        >
          {(
            [
              { id: "signin", label: "Sign In" },
              { id: "signup", label: "Create Account" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              data-testid={`auth-tab-${item.id}`}
              onClick={() => {
                setTab(item.id);
                setError(null);
                setNotice(null);
              }}
              className={`min-h-[44px] flex-1 rounded-lg px-3 py-2 font-extrabold transition ${
                tab === item.id
                  ? "bg-white text-stone-900 shadow-sm dark:bg-slate-800 dark:text-stone-100"
                  : "text-stone-500 dark:text-stone-400"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          {tab === "signup" ? (
            <div>
              <label
                htmlFor="display-name"
                className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-300"
              >
                Name (optional)
              </label>
              <input
                id="display-name"
                type="text"
                data-testid="auth-name-input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Allan"
                autoComplete="name"
                className="min-h-[46px] w-full rounded-xl border-2 border-stone-200 bg-stone-50 px-3.5 py-2.5 text-base outline-none focus:border-rose-400 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:focus:border-rose-400"
              />
            </div>
          ) : null}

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
              minLength={6}
              data-testid="auth-password-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={tab === "signup" ? "At least 6 characters" : "Your password"}
              autoComplete={tab === "signin" ? "current-password" : "new-password"}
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

          {notice ? (
            <p
              role="status"
              data-testid="auth-notice"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
            >
              {notice}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            data-testid="auth-submit-btn"
            className="min-h-[50px] w-full rounded-2xl border-b-4 border-rose-700 bg-rose-600 px-4 py-3 text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0 disabled:opacity-60"
          >
            {busy
              ? tab === "signin"
                ? "Signing in…"
                : "Creating account…"
              : tab === "signin"
                ? "Sign In ▶"
                : "Create Account ▶"}
          </button>
        </form>
      </div>

      <p className="mt-5 text-center text-xs text-stone-500 dark:text-stone-400">
        Your progress is saved privately to your account and syncs automatically on desktop and
        iOS Safari.{" "}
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
