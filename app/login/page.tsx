import { Suspense } from "react";
import { SubmitButton } from "../submit-button";
import { login } from "./actions";

// searchParams is request-time data, so it renders inside Suspense (Cache Components).
async function LoginError({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <p role="alert" className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
      Wrong email or password.
    </p>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm overflow-hidden rounded border border-line bg-panel shadow-sm">
        <div className="flex items-center gap-2 border-t-2 border-t-accent bg-sidebar px-5 py-3 text-white">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-accent text-xs font-bold text-white">M</span>
          <h1 className="text-base font-bold">Mel Auto Care</h1>
        </div>
        <form action={login} className="flex flex-col gap-4 p-5">
          <label className="flex flex-col gap-1 text-sm">
            Email
            <input
              name="email"
              type="email"
              required
              autoComplete="username"
              className="rounded border border-line px-3 py-2 focus:border-accent focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Password
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="rounded border border-line px-3 py-2 focus:border-accent focus:outline-none"
            />
          </label>
          <Suspense>
            <LoginError searchParams={searchParams} />
          </Suspense>
          <SubmitButton pendingText="Signing in…" className="rounded bg-accent px-3 py-2 font-bold text-white hover:bg-accent-dark">
            Sign in
          </SubmitButton>
        </form>
      </div>
    </main>
  );
}
