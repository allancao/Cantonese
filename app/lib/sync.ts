import { fallbackNameFromEmail, getCachedUser, setCachedUser, type AuthUser } from "./auth";
import { loadProgress, saveProgress } from "./srs";
import { createClient } from "./supabase/client";
import type { LifetimeStats, ProgressState, WordProgress } from "./types";

interface RemoteWordRow {
  user_id: string;
  word_id: string;
  box: number;
  due_at: string;
  correct_count: number;
  incorrect_count: number;
  last_seen_at: string;
  updated_at: string;
}

interface RemoteStatsRow {
  user_id: string;
  display_name: string;
  avatar: string;
  xp: number;
  daily_xp: number;
  daily_goal: number;
  last_active_date: string | null;
  streak_days: number;
  best_streak: number;
  stamps: number[];
  scene_stars: Record<string, number>;
  sessions: number;
  reviewed: number;
  correct: number;
  partial: number;
  incorrect: number;
  updated_at: string;
}

const LAST_SYNC_KEY = "jyutplay:last-sync-at";

export function getLastSyncedAt(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LAST_SYNC_KEY);
  } catch {
    return null;
  }
}

function recordLastSyncedAt() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
  } catch {
    // Ignore storage errors
  }
}

function toWordProgress(row: RemoteWordRow): WordProgress {
  return {
    box: row.box,
    dueAt: row.due_at,
    correctCount: row.correct_count,
    incorrectCount: row.incorrect_count,
    lastSeenAt: row.last_seen_at,
    updatedAt: row.updated_at,
  };
}

function toWordRow(userId: string, wordId: string, progress: WordProgress): RemoteWordRow {
  return {
    user_id: userId,
    word_id: wordId,
    box: progress.box,
    due_at: progress.dueAt,
    correct_count: progress.correctCount,
    incorrect_count: progress.incorrectCount,
    last_seen_at: progress.lastSeenAt,
    updated_at: progress.updatedAt,
  };
}

function toStatsRow(
  userId: string,
  stats: LifetimeStats,
  profile: { displayName: string; avatar: string }
): RemoteStatsRow {
  const starsJson: Record<string, number> = {};
  for (const [k, v] of Object.entries(stats.sceneStars)) {
    starsJson[String(k)] = v;
  }
  return {
    user_id: userId,
    display_name: profile.displayName,
    avatar: profile.avatar,
    xp: stats.xp,
    daily_xp: stats.dailyXp,
    daily_goal: stats.dailyGoal,
    last_active_date: stats.lastActiveDate,
    streak_days: stats.streakDays,
    best_streak: stats.bestStreak,
    stamps: stats.stamps,
    scene_stars: starsJson,
    sessions: stats.sessions,
    reviewed: stats.reviewed,
    correct: stats.correct,
    partial: stats.partial,
    incorrect: stats.incorrect,
    updated_at: new Date().toISOString(),
  };
}

async function resolveSignedInUser(): Promise<AuthUser | null> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    setCachedUser(null);
    return null;
  }
  const existing = getCachedUser();
  const metaName =
    typeof data.user.user_metadata?.display_name === "string"
      ? data.user.user_metadata.display_name
      : undefined;
  const user: AuthUser = {
    id: data.user.id,
    email: data.user.email ?? "",
    displayName:
      existing && existing.id === data.user.id
        ? existing.displayName
        : metaName || fallbackNameFromEmail(data.user.email),
    avatar: existing && existing.id === data.user.id ? existing.avatar : "🧋",
  };
  setCachedUser(user);
  return user;
}

export function pushProgress(wordId: string, progress: WordProgress): void {
  const cached = getCachedUser();
  if (!cached) return;
  const supabase = createClient();
  void supabase
    .from("user_word_progress")
    .upsert(toWordRow(cached.id, wordId, progress), { onConflict: "user_id,word_id" })
    .then(
      ({ error }) => {
        if (!error) recordLastSyncedAt();
      },
      () => undefined
    );
}

export function pushStats(
  stats: LifetimeStats,
  profileOverride?: { displayName: string; avatar: string }
): void {
  const cached = getCachedUser();
  if (!cached) return;
  const profile = profileOverride ?? { displayName: cached.displayName, avatar: cached.avatar };
  const supabase = createClient();
  void supabase
    .from("user_stats")
    .upsert(toStatsRow(cached.id, stats, profile), { onConflict: "user_id" })
    .then(
      ({ error }) => {
        if (!error) recordLastSyncedAt();
      },
      () => undefined
    );
}

export async function updateUserProfile(
  displayName: string,
  avatar: string
): Promise<{ ok: boolean; error?: string }> {
  const user = (await resolveSignedInUser()) ?? getCachedUser();
  if (!user) return { ok: false, error: "Not signed in." };

  const cleanName = displayName.trim() || fallbackNameFromEmail(user.email);
  const nextUser: AuthUser = { ...user, displayName: cleanName, avatar };
  setCachedUser(nextUser);

  const local = loadProgress(user.id);
  const supabase = createClient();
  const { error } = await supabase
    .from("user_stats")
    .upsert(toStatsRow(user.id, local.stats, { displayName: cleanName, avatar }), {
      onConflict: "user_id",
    });
  if (error) return { ok: false, error: error.message };
  recordLastSyncedAt();
  return { ok: true };
}

/** Merge remote word progress and gamification stats monotonically so no earned XP, stars, or stamps are lost. */
export function mergeRemote(
  local: ProgressState,
  rows: RemoteWordRow[],
  remoteStats?: RemoteStatsRow | null
): { state: ProgressState; changed: number } {
  const words = { ...local.words };
  let changed = 0;
  for (const row of rows) {
    const incoming = toWordProgress(row);
    const existing = words[row.word_id];
    if (!existing || new Date(incoming.updatedAt) > new Date(existing.updatedAt)) {
      words[row.word_id] = incoming;
      changed += 1;
    }
  }

  let stats: LifetimeStats = { ...local.stats };
  if (remoteStats) {
    const mergedStamps = Array.from(
      new Set([...(local.stats.stamps ?? []), ...(remoteStats.stamps ?? [])])
    ).sort((a, b) => a - b);

    const mergedStars: Record<number, number> = { ...local.stats.sceneStars };
    for (const [k, v] of Object.entries(remoteStats.scene_stars ?? {})) {
      const level = Number(k);
      if (!Number.isNaN(level)) {
        mergedStars[level] = Math.max(mergedStars[level] ?? 0, Number(v) || 0);
      }
    }

    const latestDate =
      local.stats.lastActiveDate && remoteStats.last_active_date
        ? local.stats.lastActiveDate > remoteStats.last_active_date
          ? local.stats.lastActiveDate
          : remoteStats.last_active_date
        : (local.stats.lastActiveDate ?? remoteStats.last_active_date ?? null);

    const dailyXp =
      latestDate === local.stats.lastActiveDate && latestDate === remoteStats.last_active_date
        ? Math.max(local.stats.dailyXp, remoteStats.daily_xp)
        : latestDate === remoteStats.last_active_date
          ? remoteStats.daily_xp
          : local.stats.dailyXp;

    stats = {
      sessions: Math.max(local.stats.sessions, remoteStats.sessions),
      reviewed: Math.max(local.stats.reviewed, remoteStats.reviewed),
      correct: Math.max(local.stats.correct, remoteStats.correct),
      partial: Math.max(local.stats.partial, remoteStats.partial),
      incorrect: Math.max(local.stats.incorrect, remoteStats.incorrect),
      xp: Math.max(local.stats.xp, remoteStats.xp),
      dailyXp,
      dailyGoal: local.stats.dailyGoal || remoteStats.daily_goal || 60,
      lastActiveDate: latestDate,
      streakDays: Math.max(local.stats.streakDays, remoteStats.streak_days),
      bestStreak: Math.max(local.stats.bestStreak, remoteStats.best_streak),
      stamps: mergedStamps,
      sceneStars: mergedStars,
    };

    if (
      stats.xp !== local.stats.xp ||
      mergedStamps.length !== local.stats.stamps.length ||
      stats.streakDays !== local.stats.streakDays
    ) {
      changed += 1;
    }
  }

  return { state: { words, stats, mistakes: local.mistakes ?? [] }, changed };
}

export interface PullResult {
  ok: boolean;
  merged: number;
  error?: string;
}

/** Pull the signed-in user's words, profile metadata, and gamification stats from Supabase. */
export async function pullProgress(): Promise<PullResult> {
  const user = await resolveSignedInUser();
  if (!user) return { ok: false, merged: 0, error: "Sign in to sync your progress." };

  try {
    const supabase = createClient();
    const [wordsRes, statsRes] = await Promise.all([
      supabase.from("user_word_progress").select("*").eq("user_id", user.id),
      supabase.from("user_stats").select("*").eq("user_id", user.id).maybeSingle(),
    ]);

    if (wordsRes.error) return { ok: false, merged: 0, error: wordsRes.error.message };

    const remoteStats = statsRes.error ? null : (statsRes.data as RemoteStatsRow | null);
    if (remoteStats) {
      setCachedUser({
        ...user,
        displayName: remoteStats.display_name || user.displayName,
        avatar: remoteStats.avatar || user.avatar,
      });
    }

    const { state, changed } = mergeRemote(
      loadProgress(user.id),
      (wordsRes.data ?? []) as RemoteWordRow[],
      remoteStats
    );
    saveProgress(state, user.id);
    recordLastSyncedAt();
    return { ok: true, merged: changed };
  } catch (error) {
    return { ok: false, merged: 0, error: (error as Error).message };
  }
}

/** Upload every locally-cached word and gamification stats for the signed-in user. */
export async function pushAllProgress(): Promise<PullResult> {
  const user = await resolveSignedInUser();
  if (!user) return { ok: false, merged: 0, error: "Sign in to sync your progress." };

  const local = loadProgress(user.id);
  const rows = Object.entries(local.words).map(([wordId, progress]) =>
    toWordRow(user.id, wordId, progress)
  );

  try {
    const supabase = createClient();
    if (rows.length > 0) {
      const { error } = await supabase
        .from("user_word_progress")
        .upsert(rows, { onConflict: "user_id,word_id" });
      if (error) return { ok: false, merged: 0, error: error.message };
    }
    const { error: statsErr } = await supabase
      .from("user_stats")
      .upsert(toStatsRow(user.id, local.stats, { displayName: user.displayName, avatar: user.avatar }), {
        onConflict: "user_id",
      });
    if (statsErr) return { ok: false, merged: 0, error: statsErr.message };
    recordLastSyncedAt();
    return { ok: true, merged: rows.length };
  } catch (error) {
    return { ok: false, merged: 0, error: (error as Error).message };
  }
}

/** Full bidirectional reconciliation: pull remote changes, merge, then push any local updates. */
export async function syncNow(): Promise<PullResult> {
  const pulled = await pullProgress();
  if (!pulled.ok) return pulled;
  const pushed = await pushAllProgress();
  if (!pushed.ok) return pushed;
  return { ok: true, merged: pulled.merged };
}
