import Link from "next/link";
import { loginAction } from "@/lib/actions/auth";
import { countUsers } from "@/lib/db";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const hasUsers = (await countUsers()) > 0;
  const isLocal = !process.env.DATABASE_URL?.trim();

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="panel">
        <p className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
          Bahnhof Garage Mellingen GmbH
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold">Anmelden</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Werkstatt, CRM und Fahrzeugbestand (Schweiz, CHF, Europe/Zurich).
        </p>
        {params.error ? (
          <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {params.error}
          </p>
        ) : null}
        {!hasUsers ? (
          <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Noch kein Benutzer vorhanden. Bitte zuerst die{" "}
            <Link className="underline" href="/setup">
              Ersteinrichtung
            </Link>{" "}
            durchführen.
          </p>
        ) : null}
        <form action={loginAction} className="mt-6 space-y-4">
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
              autoComplete="current-password"
            />
          </label>
          <button className="btn-primary w-full" type="submit">
            Einloggen
          </button>
        </form>
        <p className="mt-4 text-xs text-[var(--muted)]">
          {isLocal
            ? "Lokal: Demo-Zugang laut README · SMS/Mail nur Testmodus"
            : "SMS/Mail nur Testmodus · Produktion ohne vorgefertigtes Admin-Passwort"}
        </p>
      </div>
    </div>
  );
}
