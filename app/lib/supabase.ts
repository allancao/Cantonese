import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabaseConfig";

const clients = new Map<string, SupabaseClient>();

/**
 * Returns a Supabase client scoped with the `x-device-id` header so Postgres RLS
 * allows access only to rows matching this learner profile's UUID sync code.
 */
export function supabase(deviceId: string): SupabaseClient {
  const key = deviceId.trim().toLowerCase();
  const existing = clients.get(key);
  if (existing) return existing;

  const client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        "x-device-id": key,
      },
    },
  });
  clients.set(key, client);
  return client;
}
