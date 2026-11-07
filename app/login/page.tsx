import { Suspense } from "react";
import { SubmitButton } from "../submit-button";
import { login } from "./actions";

// searchParams is request-time data, so it renders inside Suspense (Cache Components).
async function LoginError({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <p role="alert" className="text-red-600">
      Wrong email or password.
    </p>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <form action={login} className="flex w-full max-w-sm flex-col gap-4">
        <h1 className="text-2xl font-semibold">Workshop</h1>
        <label className="flex flex-col gap-1">
          Email
          <input
            name="email"
            type="email"
            required
            autoComplete="username"
            className="rounded border px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1">
          Password
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            className="rounded border px-3 py-2"
          />
        </label>
        <Suspense>
          <LoginError searchParams={searchParams} />
        </Suspense>
        <SubmitButton pendingText="Signing in…" className="rounded bg-black px-3 py-2 text-white">
          Sign in
        </SubmitButton>
      </form>
    </main>
  );
}
