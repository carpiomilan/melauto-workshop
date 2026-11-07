import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Staff = { id: string; full_name: string; role: "admin" | "advisor" | "mechanic" };

/**
 * The signed-in, active staff member, or a redirect to /login. Use at the top of every
 * page and Server Function: Server Functions are reachable by direct POST, so the proxy
 * alone isn't enough. RLS is still the real gate on the data.
 */
export async function requireStaff() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");

  const { data: staff } = await supabase
    .from("staff")
    .select("id, full_name, role")
    .eq("id", data.claims.sub)
    .eq("active", true)
    .maybeSingle();

  return { supabase, staff: staff as Staff | null };
}
