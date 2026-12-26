"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PROGRESS_EVENT } from "../components/SyncInit";
import { AUTH_EVENT, getCachedUser, signOutUser, type AuthUser } from "../lib/auth";
import { emptyProgress, loadProgress } from "../lib/srs";
import { getLastSyncedAt, syncNow } from "../lib/sync";
import type { ProgressState } from "../lib/types";

type Status = { kind: "idle" | "busy" | "ok" | "error"; message: string };

export default function SyncPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [progress, setProgress] = useState<ProgressState>(emptyProgress());
  const [lastSynced, setLastSynced] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle", message: "" });

  useEffect(() => {
    const refresh = () => {
      setUser(getCachedUser());
      setProgress(loadProgress());
      setLastSynced(getLastSyncedAt());
    };
    refresh();
    window.addEventListener(AUTH_EVENT, refresh);
    window.addEventListener(PROGRESS_EVENT, refresh);
    return () => {
      window.removeEventListener(AUTH_EVENT, refresh);
      window.removeEventListener(PROGRESS_EVENT, refresh);
    };
  }, []);

  async function handleSyncNow() {
    setStatus({ kind: "busy", message: "Syncing with your account…" });
    const result = await syncNow();
    if (!result.ok) {
      setStatus({ kind: "error", message: result.error ?? "Could not reach Supabase." });
      return;
    }
    setProgress(loadProgress());
    setLastSynced(getLastSyncedAt());
    window.dispatchEvent(new Event(PROGRESS_EVENT));
    setStatus({
      kind: "ok",
      message:
        result.merged > 0
          ? `Synced! Updated ${result.merged} item${result.merged === 1 ? "" : "s"} from your account.`
          : "All caught up — your progress is synced to your account.",
    });
  }

  async function handleSignOut() {
    await signOutUser();
    router.replace("/login");
    router.refresh();
  }

  const learnedCount = Object.keys(progress.words).length;

  return (
    <main>
      <Link
        href="/"
        className="inline-flex min-h-[44px] items-center text-sm font-semibold text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
      >
        ← All scenes
      </Link>

      <h1 className="mb-2 mt-1 text-2xl font-black tracking-tight">Account &amp; Cloud Sync</h1>
      <p className="mb-6 text-sm text-stone-600 dark:text-stone-300">
        Your progress, XP, daily streaks, and Hong Kong Passport Stamps automatically follow your
        account—just sign in on any phone, iPad, or computer.
      </p>

      <section className="rounded-2xl border-2 border-stone-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-2xl dark:bg-amber-950/60">
            {user?.avatar ?? "🧋"}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-extrabold text-stone-900 dark:text-stone-100">
              {user?.displayName ?? "Signed-in Learner"}
            </p>
            <p
              data-testid="sync-account-email"
              className="truncate text-xs text-stone-500 dark:text-stone-400"
            >
              {user?.email ?? "Loading account…"}
            </p>
          </div>
          <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            ☁️ Active
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-stone-50 p-3 dark:bg-slate-950">
            <p className="text-[11px] font-bold uppercase text-stone-400">Phrases</p>
            <p className="mt-0.5 text-lg font-black">{learnedCount}</p>
          </div>
          <div className="rounded-xl bg-stone-50 p-3 dark:bg-slate-950">
            <p className="text-[11px] font-bold uppercase text-stone-400">Total XP</p>
            <p className="mt-0.5 text-lg font-black">{progress.stats.xp}</p>
          </div>
          <div className="rounded-xl bg-stone-50 p-3 dark:bg-slate-950">
            <p className="text-[11px] font-bold uppercase text-stone-400">Stamps</p>
            <p className="mt-0.5 text-lg font-black">{progress.stats.stamps.length}/6</p>
          </div>
        </div>

        {lastSynced ? (
          <p className="mt-3 text-center text-xs text-stone-500 dark:text-stone-400">
            Last synced: {new Date(lastSynced).toLocaleString()}
          </p>
        ) : null}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            data-testid="sync-now-btn"
            onClick={() => void handleSyncNow()}
            disabled={status.kind === "busy"}
            className="min-h-[46px] flex-1 rounded-xl border-b-4 border-rose-700 bg-rose-600 px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0 disabled:opacity-50"
          >
            {status.kind === "busy" ? "Syncing…" : "Sync now"}
          </button>
          <button
            type="button"
            data-testid="sync-sign-out-btn"
            onClick={() => void handleSignOut()}
            className="min-h-[46px] rounded-xl border-2 border-stone-200 px-5 py-2.5 text-sm font-bold text-stone-700 transition hover:bg-stone-50 dark:border-slate-700 dark:text-stone-200 dark:hover:bg-slate-800"
          >
            Sign out
          </button>
        </div>

        {status.message ? (
          <p
            data-testid="sync-status"
            className={`mt-3 text-xs font-semibold ${
              status.kind === "error"
                ? "text-rose-600 dark:text-rose-400"
                : "text-emerald-700 dark:text-emerald-400"
            }`}
          >
            {status.message}
          </p>
        ) : null}
      </section>
    </main>
  );
}
