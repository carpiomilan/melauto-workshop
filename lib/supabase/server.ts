import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/lib/database.types";
import { connection } from "next/server";

// Server client for Server Components, Server Functions and Route Handlers.
// Create one per request; never share it across requests.
export async function createClient() {
  // Supabase reads the clock (token expiry); Cache Components forbids that while
  // prerendering, so mark everything after this as request-time.
  await connection();
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Server Components can't set cookies. Safe to ignore once the
            // session-refresh proxy (B1b) refreshes sessions on every request.
          }
        },
      },
    },
  );
}
