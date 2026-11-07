import { createBrowserClient } from "@supabase/ssr";

// Browser (Client Component) client. Session lives in cookies so the server can read it.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
