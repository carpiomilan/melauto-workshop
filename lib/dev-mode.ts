import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";

// SERVER ONLY. Developer mode: an admin turns it on (password again) on one device for an
// hour, to delete test documents before go-live. The cookie only shows the delete panels;
// the database still decides (admin only, nothing imported or in Xero, off after cutover).

export const DEV_COOKIE = "dev_mode";
export const DEV_MINUTES = 60;

/** When developer mode ends on this device (ms), or null if it's off. */
export async function devModeUntil(): Promise<number | null> {
  const until = Number((await cookies()).get(DEV_COOKIE)?.value);
  return until > Date.now() ? until : null;
}

/** Checks a password with a throwaway sign-in, then ends just that session. */
export async function passwordIsRight(email: string, password: string): Promise<boolean> {
  const check = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await check.auth.signInWithPassword({ email, password });
  if (error) return false;
  await check.auth.signOut({ scope: "local" });
  return true;
}
