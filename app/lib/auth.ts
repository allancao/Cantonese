import { createClient } from "./supabase/client";

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  avatar: string;
}

export const AUTH_EVENT = "jyutplay:auth-changed";
export const AVATAR_CHOICES = ["🧋", "🥟", "🐼", "🦁", "🦊", "🐉", "🐰", "🐱"] as const;

const USER_CACHE_KEY = "jyutplay:auth-user:v1";

let currentUser: AuthUser | null = null;

export function getCachedUser(): AuthUser | null {
  if (currentUser) return currentUser;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(USER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUser;
    if (parsed && typeof parsed.id === "string") {
      currentUser = parsed;
      return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function setCachedUser(user: AuthUser | null): void {
  currentUser = user;
  if (typeof window !== "undefined") {
    try {
      if (user) {
        window.localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
      } else {
        window.localStorage.removeItem(USER_CACHE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new Event(AUTH_EVENT));
  }
}

export function getCurrentUserId(): string {
  return getCachedUser()?.id ?? "anonymous";
}

export function fallbackNameFromEmail(email: string | undefined): string {
  if (!email) return "Learner";
  const prefix = email.split("@")[0]?.trim();
  if (!prefix) return "Learner";
  return prefix.charAt(0).toUpperCase() + prefix.slice(1);
}

export async function signOutUser(): Promise<void> {
  const supabase = createClient();
  await supabase.auth.signOut();
  setCachedUser(null);
}
