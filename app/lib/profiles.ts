import type { LearnerProfile } from "./types";

const PROFILES_KEY = "jyutplay:profiles:v2";
const ACTIVE_PROFILE_KEY = "jyutplay:active-profile:v2";
export const PROFILE_EVENT = "jyutplay:profile-changed";

export const AVATAR_CHOICES = ["🧋", "🥟", "🐼", "🦁", "🦊", "🐉", "🐰", "🐱"] as const;

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "00000000-0000-4000-8000-" + Math.random().toString(16).slice(2, 14).padEnd(12, "0");
}

export function defaultProfiles(): LearnerProfile[] {
  return [
    {
      id: "default-learner",
      name: "Learner",
      avatar: "🧋",
      deviceId: "11111111-1111-4111-8111-111111111111",
    },
  ];
}

export function loadProfiles(): LearnerProfile[] {
  if (typeof window === "undefined") return defaultProfiles();
  try {
    const raw = window.localStorage.getItem(PROFILES_KEY);
    if (!raw) {
      const initial = defaultProfiles().map((p) => ({ ...p, deviceId: makeUuid() }));
      window.localStorage.setItem(PROFILES_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as LearnerProfile[];
    if (!Array.isArray(parsed) || parsed.length === 0) return defaultProfiles();
    return parsed;
  } catch {
    return defaultProfiles();
  }
}

export function saveProfiles(profiles: LearnerProfile[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // Storage unavailable
  }
  window.dispatchEvent(new Event(PROFILE_EVENT));
}

export function getActiveProfile(): LearnerProfile {
  const profiles = loadProfiles();
  if (typeof window === "undefined") return profiles[0];
  try {
    const activeId = window.localStorage.getItem(ACTIVE_PROFILE_KEY);
    return profiles.find((p) => p.id === activeId) ?? profiles[0];
  } catch {
    return profiles[0];
  }
}

export function setActiveProfile(profileId: string): LearnerProfile {
  const profiles = loadProfiles();
  const chosen = profiles.find((p) => p.id === profileId) ?? profiles[0];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ACTIVE_PROFILE_KEY, chosen.id);
    } catch {
      // Storage unavailable
    }
    window.dispatchEvent(new Event(PROFILE_EVENT));
  }
  return chosen;
}

export function createProfile(name: string, avatar: string): LearnerProfile {
  const profiles = loadProfiles();
  const created: LearnerProfile = {
    id: `profile-${Date.now()}`,
    name: name.trim() || "Learner",
    avatar,
    deviceId: makeUuid(),
  };
  saveProfiles([...profiles, created]);
  return setActiveProfile(created.id);
}

export function updateActiveProfileDeviceId(deviceId: string): boolean {
  const profiles = loadProfiles();
  const active = getActiveProfile();
  const next = profiles.map((p) =>
    p.id === active.id ? { ...p, deviceId: deviceId.trim().toLowerCase() } : p
  );
  saveProfiles(next);
  return true;
}
