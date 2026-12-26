"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[JyutPlay ErrorBoundary]", error);
  }, [error]);

  return (
    <main className="py-10">
      <section className="rounded-3xl border-2 border-rose-200 bg-white p-6 text-center shadow-sm dark:border-rose-900/60 dark:bg-slate-900">
        <p className="text-4xl" aria-hidden="true">
          🧋
        </p>
        <h1 className="mt-2 text-xl font-black text-stone-900 dark:text-stone-100">
          Oops — something hiccuped!
        </h1>
        <p className="mt-2 text-sm text-stone-600 dark:text-stone-300">
          Your progress is safely saved. Tap below to jump right back in.
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="min-h-[48px] w-full rounded-2xl border-b-4 border-rose-700 bg-rose-600 px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0"
          >
            Try again ▶
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border-2 border-stone-200 bg-white px-4 py-2 text-sm font-bold text-stone-700 hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-800 dark:text-stone-200"
          >
            Back to Home
          </Link>
        </div>

        {error?.message ? (
          <details className="mt-4 rounded-xl bg-stone-50 p-3 text-left text-[11px] text-stone-500 dark:bg-slate-950 dark:text-stone-400">
            <summary className="cursor-pointer font-bold">Technical details</summary>
            <p className="mt-1 break-words font-mono">{error.message}</p>
          </details>
        ) : null}
      </section>
    </main>
  );
}
