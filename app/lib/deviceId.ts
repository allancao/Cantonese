import { getActiveProfile, updateActiveProfileDeviceId } from "./profiles";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isSyncCode(value: string): boolean {
  return UUID_RE.test(value.trim());
}

/** Each learner profile holds its own UUID sync code. */
export function getDeviceId(): string | null {
  if (typeof window === "undefined") return null;
  const profile = getActiveProfile();
  return isSyncCode(profile.deviceId) ? profile.deviceId : null;
}

/** Adopting another device's code links the active learner profile to that sync stream. */
export function setDeviceId(id: string): boolean {
  if (!isSyncCode(id)) return false;
  return updateActiveProfileDeviceId(id);
}
