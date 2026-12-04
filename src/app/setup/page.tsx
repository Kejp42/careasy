import Link from "next/link";
import { redirect } from "next/navigation";
import { setupAdminAction } from "@/lib/actions/setup";
import { countUsers } from "@/lib/db";

export default async function SetupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const users = await countUsers();
  if (users > 0) {
    redirect("/login");
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="panel">
        <p className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
          Ersteinrichtung
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold">
          Admin anlegen
        </h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Kein Demo-Login in Produktion. Legen Sie hier den ersten
          Administrator fest (Passwort min. 10 Zeichen).
        </p>
        {params.error ? (
          <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {params.error}
          </p>
        ) : null}
        <form action={setupAdminAction} className="mt-6 space-y-4">
          <label className="block text-sm">
            <span className="mb-1 block text-[var(--muted)]">Garage</span>
            <input className="field" name="garage_name" required />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-[var(--muted)]">Ihr Name</span>
            <input className="field" name="full_name" required />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-[var(--muted)]">E-Mail</span>
            <input className="field" name="email" type="email" required />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-[var(--muted)]">Passwort</span>
            <input
              className="field"
              name="password"
              type="password"
              required
              minLength={10}
              autoComplete="new-password"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-[var(--muted)]">
              Passwort bestätigen
            </span>
            <input
              className="field"
              name="password_confirm"
              type="password"
              required
              minLength={10}
              autoComplete="new-password"
            />
          </label>
          <button className="btn-primary w-full" type="submit">
            Einrichtung abschliessen
          </button>
        </form>
        <p className="mt-4 text-xs text-[var(--muted)]">
          Bereits eingerichtet?{" "}
          <Link className="underline" href="/login">
            Zur Anmeldung
          </Link>
        </p>
      </div>
    </div>
  );
}
