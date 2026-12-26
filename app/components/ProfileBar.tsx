"use client";

import { useEffect, useState } from "react";
import {
  AVATAR_CHOICES,
  createProfile,
  getActiveProfile,
  loadProfiles,
  PROFILE_EVENT,
  setActiveProfile,
} from "../lib/profiles";
import { loadSfxEnabled, playPopSfx, saveSfxEnabled, SFX_EVENT } from "../lib/sfx";
import type { LearnerProfile, ProgressState } from "../lib/types";

export function ProfileBar({ progress }: { progress: ProgressState }) {
  const [profiles, setProfiles] = useState<LearnerProfile[]>([]);
  const [active, setActive] = useState<LearnerProfile | null>(null);
  const [open, setOpen] = useState(false);
  const [sfxOn, setSfxOn] = useState(true);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newAvatar, setNewAvatar] = useState<string>("🥟");

  useEffect(() => {
    const sync = () => {
      setProfiles(loadProfiles());
      setActive(getActiveProfile());
    };
    const syncSfx = () => setSfxOn(loadSfxEnabled());
    sync();
    syncSfx();
    window.addEventListener(PROFILE_EVENT, sync);
    window.addEventListener(SFX_EVENT, syncSfx);
    return () => {
      window.removeEventListener(PROFILE_EVENT, sync);
      window.removeEventListener(SFX_EVENT, syncSfx);
    };
  }, []);

  return (
    <div className="mb-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-amber-200/80 bg-white px-3 py-2.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => {
            playPopSfx();
            setOpen((v) => !v);
          }}
          aria-expanded={open}
          data-testid="profile-switcher-btn"
          className="flex min-h-[44px] items-center gap-2 rounded-xl px-2 py-1 text-left transition hover:bg-amber-50 dark:hover:bg-slate-800"
        >
          <span className="text-2xl leading-none" aria-hidden="true">
            {active?.avatar ?? "🧋"}
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-bold text-stone-900 dark:text-stone-100">
              {active?.name ?? "Learner"}
            </span>
            <span className="block text-[11px] font-medium text-amber-700 dark:text-amber-400">
              Everyday Cantonese ▾
            </span>
          </span>
        </button>

        <div className="flex items-center gap-1.5">
          <span
            data-testid="streak-pill"
            title="Daily learning streak"
            className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-1 text-xs font-bold text-orange-700 dark:bg-orange-950/60 dark:text-orange-300"
          >
            🔥 {progress.stats.streakDays}d
          </span>
          <span
            data-testid="xp-pill"
            title="Total XP earned"
            className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
          >
            ⚡ {progress.stats.xp} XP
          </span>
          <button
            type="button"
            onClick={() => {
              const next = !sfxOn;
              saveSfxEnabled(next);
              if (next) playPopSfx();
            }}
            aria-label={sfxOn ? "Mute sound effects" : "Unmute sound effects"}
            aria-pressed={sfxOn}
            title={sfxOn ? "Sound effects on" : "Sound effects muted"}
            className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-stone-200 bg-stone-50 text-stone-700 transition hover:bg-stone-100 dark:border-slate-700 dark:bg-slate-800 dark:text-stone-200 dark:hover:bg-slate-700"
          >
            {sfxOn ? (
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5 text-stone-400"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {open && active ? (
        <div
          data-testid="profile-drawer"
          className="animate-pop mt-2 rounded-2xl border-2 border-amber-200 bg-white p-4 shadow-md dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Learner Profiles
            </h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-[36px] px-2 text-xs font-semibold text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200"
            >
              Done
            </button>
          </div>

          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {profiles.map((profile) => {
              const isCurrent = profile.id === active.id;
              return (
                <button
                  key={profile.id}
                  type="button"
                  data-testid={`select-profile-${profile.id}`}
                  onClick={() => {
                    playPopSfx();
                    setActiveProfile(profile.id);
                    setOpen(false);
                  }}
                  className={`flex min-h-[48px] items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-left transition ${
                    isCurrent
                      ? "border-rose-500 bg-rose-50/70 dark:border-rose-400 dark:bg-rose-950/30"
                      : "border-stone-200 hover:border-amber-300 dark:border-slate-700 dark:hover:border-slate-500"
                  }`}
                >
                  <span className="text-2xl">{profile.avatar}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-bold">{profile.name}</span>
                  {isCurrent ? (
                    <span className="text-xs font-bold text-rose-600 dark:text-rose-400">Active</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="mt-3 border-t border-stone-200 pt-3 dark:border-slate-800">
            {!adding ? (
              <button
                type="button"
                data-testid="add-profile-btn"
                onClick={() => setAdding(true)}
                className="min-h-[40px] rounded-lg px-2.5 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
              >
                + Add another learner profile
              </button>
            ) : (
              <form
                className="space-y-2.5 rounded-xl bg-amber-50/70 p-3 dark:bg-slate-950"
                onSubmit={(e) => {
                  e.preventDefault();
                  createProfile(newName, newAvatar);
                  setNewName("");
                  setAdding(false);
                  setOpen(false);
                }}
              >
                <input
                  type="text"
                  data-testid="new-profile-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Name (e.g. Allan or Maya)"
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
                <div className="flex flex-wrap gap-1.5">
                  {AVATAR_CHOICES.map((av) => (
                    <button
                      key={av}
                      type="button"
                      onClick={() => setNewAvatar(av)}
                      className={`flex h-10 w-10 items-center justify-center rounded-lg border text-lg ${
                        newAvatar === av
                          ? "border-rose-500 bg-rose-50 dark:bg-rose-950"
                          : "border-stone-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                      }`}
                    >
                      {av}
                    </button>
                  ))}
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAdding(false)}
                    className="min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium text-stone-500"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    data-testid="save-profile-btn"
                    className="min-h-[38px] rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-rose-500"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
