import { cache } from "react";
import { cookies } from "next/headers";
import { requireStaff } from "@/lib/staff";
import { BRANCH_COOKIE } from "@/lib/supabase/server";

export type Branch = {
  id: string; code: string; name: string; business_name: string; abn: string | null; address: string | null;
  phone: string | null; email: string | null; website: string | null; payment_note: string | null;
};

/**
 * The signed-in person's branches and the one this device is working in. Same rule as the
 * database's private.current_location(): the switcher's choice if they have it, else their
 * first branch (sort_order, then name). Branch access itself is set by the developers (staff_locations).
 */
export const myBranches = cache(async function myBranches() {
  const { supabase } = await requireStaff();
  const { data, error } = await supabase
    .from("locations")
    .select("id, code, name, business_name, abn, address, phone, email, website, payment_note")
    .order("sort_order")
    .order("name");
  if (error) throw error;
  const chosen = (await cookies()).get(BRANCH_COOKIE)?.value;
  const branches = data as Branch[];
  return { branches, current: branches.find((b) => b.id === chosen) ?? branches[0] ?? null };
});
