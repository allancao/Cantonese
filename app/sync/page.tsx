"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PROGRESS_EVENT } from "../components/SyncInit";
import { getDeviceId, isSyncCode, setDeviceId } from "../lib/deviceId";
import { getActiveProfile, PROFILE_EVENT } from "../lib/profiles";
import { pullProgress, pushAllProgress } from "../lib/sync";
import type { LearnerProfile } from "../lib/types";

type Status = { kind: "idle" | "busy" | "ok" | "error"; message: string };

export default function SyncPage() {
  const [profile, setProfile] = useState<LearnerProfile | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle", message: "" });

  useEffect(() => {
    const refresh = () => {
      setProfile(getActiveProfile());
      setCode(getDeviceId());
    };
    refresh();
    window.addEventListener(PROFILE_EVENT, refresh);
    return () => window.removeEventListener(PROFILE_EVENT, refresh);
  }, []);

  async function copy() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatus({ kind: "error", message: "Couldn't copy — select the code and copy it manually." });
    }
  }

  async function adopt() {
    const trimmed = input.trim().toLowerCase();
    if (!isSyncCode(trimmed)) {
      setStatus({ kind: "error", message: "That doesn't look like a sync code." });
      return;
    }
    setStatus({ kind: "busy", message: "Fetching progress…" });
    if (!setDeviceId(trimmed)) {
      setStatus({ kind: "error", message: "This browser won't let the app store the code." });
      return;
    }
    const result = await pullProgress(trimmed);
    if (!result.ok) {
      setStatus({ kind: "error", message: result.error ?? "Couldn't reach the server." });
      return;
    }
    await pushAllProgress();
    setCode(trimmed);
    setInput("");
    window.dispatchEvent(new Event(PROGRESS_EVENT));
    setStatus({
      kind: "ok",
      message:
        result.merged > 0
          ? `Synced — ${result.merged} phrases updated from the other device.`
          : "Synced — this learner profile now shares that code.",
    });
  }

  return (
    <main>
      <Link
        href="/"
        className="inline-flex min-h-[36px] items-center text-sm font-semibold text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
      >
        ← All scenes
      </Link>

      <h1 className="mb-2 mt-2 text-2xl font-black tracking-tight">Sync Progress</h1>
      <p className="mb-6 text-sm text-stone-600 dark:text-stone-300">
        Copy this sync code to another phone, iPad, or computer to keep{" "}
        <strong>
          {profile ? `${profile.avatar} ${profile.name}` : "this learner"}
        </strong>
        &apos;s progress in sync — no account needed.
      </p>

      <section className="rounded-2xl border-2 border-stone-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-bold text-stone-700 dark:text-stone-300">
          {profile ? `${profile.avatar} ${profile.name}'s sync code` : "This device's code"}
        </h2>
        <p
          data-testid="sync-code-display"
          className="mt-2 break-all rounded-xl bg-stone-100 px-3 py-2.5 font-mono text-xs dark:bg-slate-950"
        >
          {code ?? "…"}
        </p>
        <button
          type="button"
          onClick={() => void copy()}
          disabled={!code}
          className="mt-3 min-h-[44px] w-full rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
        >
          {copied ? "Copied!" : "Copy code"}
        </button>
      </section>

      <section className="mt-4 rounded-2xl border-2 border-stone-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-bold text-stone-700 dark:text-stone-300">
          Use a code from another device
        </h2>
        <input
          type="text"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="paste the sync code here"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="mt-2 w-full rounded-xl border-2 border-stone-200 bg-white px-3 py-2.5 font-mono text-xs outline-none focus:border-rose-400 dark:border-slate-700 dark:bg-slate-950 dark:focus:border-rose-400"
        />
        <button
          type="button"
          onClick={() => void adopt()}
          disabled={status.kind === "busy"}
          className="mt-3 min-h-[44px] w-full rounded-xl border-2 border-stone-300 px-4 py-2.5 text-sm font-bold transition hover:bg-stone-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          {status.kind === "busy" ? "Syncing…" : "Sync with this code"}
        </button>
        {status.message ? (
          <p
            data-testid="sync-status"
            className={`mt-3 text-xs font-medium ${
              status.kind === "error"
                ? "text-rose-600 dark:text-rose-400"
                : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {status.message}
          </p>
        ) : null}
      </section>

      <p className="mt-4 text-xs leading-relaxed text-stone-500 dark:text-stone-400">
        The code is a random identifier that works like an unguessable share link. Only
        vocabulary progress is stored — no personal information.
      </p>
    </main>
  );
}
