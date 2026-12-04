import { loginAction } from "@/lib/actions/auth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="panel">
        <p className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
          Bahnhof Garage Mellingen GmbH
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold">Anmelden</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Demo-Zugang für den Werkstattablauf (Schweiz, CHF, Europe/Zurich).
        </p>
        {params.error ? (
          <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {params.error}
          </p>
        ) : null}
        <form action={loginAction} className="mt-6 space-y-4">
          <label className="block text-sm">
            <span className="mb-1 block text-[var(--muted)]">E-Mail</span>
            <input
              className="field"
              name="email"
              type="email"
              required
              defaultValue="demo@bahnhof-garage.ch"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-[var(--muted)]">Passwort</span>
            <input
              className="field"
              name="password"
              type="password"
              required
              defaultValue="demo1234"
            />
          </label>
          <button className="btn-primary w-full" type="submit">
            Einloggen
          </button>
        </form>
        <p className="mt-4 text-xs text-[var(--muted)]">
          Demo: demo@bahnhof-garage.ch / demo1234 · SMS/Mail nur Testmodus
        </p>
      </div>
    </div>
  );
}
