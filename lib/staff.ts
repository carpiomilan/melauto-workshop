import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Staff = { id: string; full_name: string; role: "admin" | "advisor" | "mechanic" };

/**
 * The signed-in, active staff member, or a redirect to /login. Use at the top of every
 * page and Server Function: Server Functions are reachable by direct POST, so the proxy
 * alone isn't enough. RLS is still the real gate on the data.
 * Wrapped in React `cache`: the layout, header and page share one lookup per request.
 */
export const requireStaff = cache(async function requireStaff() {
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
});

/** Like requireStaff, but only for admins. Throws for anyone else. */
export async function requireAdmin() {
  const { supabase, staff } = await requireStaff();
  if (staff?.role !== "admin") throw new Error("Admins only");
  return { supabase, staff };
}
