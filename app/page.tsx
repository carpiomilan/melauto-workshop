import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logout } from "./login/actions";
import { SubmitButton } from "./submit-button";

// Reads cookies, so it renders inside Suspense (Cache Components).
async function Me() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");

  // RLS returns this row only if the user is active staff.
  const { data: me } = await supabase
    .from("staff")
    .select("full_name, role")
    .eq("id", data.claims.sub)
    .maybeSingle();

  return me ? (
    <p>
      Signed in as {me.full_name} ({me.role})
    </p>
  ) : (
    <p>This account isn&apos;t set up as staff yet. Ask an admin to add you.</p>
  );
}

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8">
      <h1 className="text-2xl font-semibold">Workshop</h1>
      <Suspense>
        <Me />
      </Suspense>
      <form action={logout}>
        <SubmitButton pendingText="Signing out…" className="rounded border px-3 py-2">
          Sign out
        </SubmitButton>
      </form>
    </main>
  );
}
