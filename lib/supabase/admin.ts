import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

/**
 * SERVER ONLY. Uses the secret key, which bypasses RLS. Only for Supabase Auth admin calls
 * (create a login, reset a password, look up login emails), always after checking the
 * caller is an admin. Everything else goes through the signed-in user's client so RLS
 * applies. SUPABASE_SECRET_KEY has no NEXT_PUBLIC_ prefix, so it never reaches browsers.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY isn't set (Vercel env or .env.local)");
  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
