import { getDeviceId } from "./deviceId";
import { loadProgress, saveProgress } from "./srs";
import { supabase } from "./supabase";
import type { LifetimeStats, ProgressState, WordProgress } from "./types";

interface RemoteWordRow {
  device_id: string;
  word_id: string;
  box: number;
  due_at: string;
  correct_count: number;
  incorrect_count: number;
  last_seen_at: string;
  updated_at: string;
}

interface RemoteStatsRow {
  device_id: string;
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

function toWordRow(deviceId: string, wordId: string, progress: WordProgress): RemoteWordRow {
  return {
    device_id: deviceId,
    word_id: wordId,
    box: progress.box,
    due_at: progress.dueAt,
    correct_count: progress.correctCount,
    incorrect_count: progress.incorrectCount,
    last_seen_at: progress.lastSeenAt,
    updated_at: progress.updatedAt,
  };
}

function toStatsRow(deviceId: string, stats: LifetimeStats): RemoteStatsRow {
  const starsJson: Record<string, number> = {};
  for (const [k, v] of Object.entries(stats.sceneStars)) {
    starsJson[String(k)] = v;
  }
  return {
    device_id: deviceId,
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

export function pushProgress(wordId: string, progress: WordProgress): void {
  const deviceId = getDeviceId();
  if (!deviceId) return;
  void supabase(deviceId)
    .from("word_progress")
    .upsert(toWordRow(deviceId, wordId, progress), { onConflict: "device_id,word_id" })
    .then(undefined, () => undefined);
}

export function pushStats(stats: LifetimeStats): void {
  const deviceId = getDeviceId();
  if (!deviceId) return;
  void supabase(deviceId)
    .from("device_stats")
    .upsert(toStatsRow(deviceId, stats), { onConflict: "device_id" })
    .then(undefined, () => undefined);
}

/** Merge remote word progress and device stats monotonically so no earned XP, stars, or stamps are lost. */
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
    if (stats.xp !== local.stats.xp || mergedStamps.length !== local.stats.stamps.length) {
      changed += 1;
    }
  }

  return { state: { words, stats }, changed };
}

export interface PullResult {
  ok: boolean;
  merged: number;
  error?: string;
}

/** Pull this profile's words and gamification stats and merge them locally. */
export async function pullProgress(deviceId?: string): Promise<PullResult> {
  const id = deviceId ?? getDeviceId();
  if (!id) return { ok: false, merged: 0, error: "No sync code on this device." };

  try {
    const client = supabase(id);
    const [wordsRes, statsRes] = await Promise.all([
      client.from("word_progress").select("*").eq("device_id", id),
      client.from("device_stats").select("*").eq("device_id", id).maybeSingle(),
    ]);

    if (wordsRes.error) return { ok: false, merged: 0, error: wordsRes.error.message };
    // Tolerate stats table error gracefully if offline/migrating
    const remoteStats = statsRes.error ? null : (statsRes.data as RemoteStatsRow | null);

    const { state, changed } = mergeRemote(
      loadProgress(),
      (wordsRes.data ?? []) as RemoteWordRow[],
      remoteStats
    );
    saveProgress(state);
    return { ok: true, merged: changed };
  } catch (error) {
    return { ok: false, merged: 0, error: (error as Error).message };
  }
}

/** Upload every locally-known word and gamification stats to the shared sync code. */
export async function pushAllProgress(): Promise<PullResult> {
  const deviceId = getDeviceId();
  if (!deviceId) return { ok: false, merged: 0, error: "No sync code on this device." };

  const local = loadProgress();
  const rows = Object.entries(local.words).map(([wordId, progress]) =>
    toWordRow(deviceId, wordId, progress)
  );

  try {
    const client = supabase(deviceId);
    if (rows.length > 0) {
      const { error } = await client
        .from("word_progress")
        .upsert(rows, { onConflict: "device_id,word_id" });
      if (error) return { ok: false, merged: 0, error: error.message };
    }
    const { error: statsErr } = await client
      .from("device_stats")
      .upsert(toStatsRow(deviceId, local.stats), { onConflict: "device_id" });
    if (statsErr) return { ok: false, merged: 0, error: statsErr.message };
    return { ok: true, merged: rows.length };
  } catch (error) {
    return { ok: false, merged: 0, error: (error as Error).message };
  }
}
