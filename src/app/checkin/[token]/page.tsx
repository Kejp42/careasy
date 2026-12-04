import { publicCheckinAction } from "@/lib/actions/checkin";
import { sqlOne } from "@/lib/db";

export default async function PublicCheckinPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ ok?: string }>;
}) {
  const { token } = await params;
  const sp = await searchParams;
  const tok = await sqlOne<{
    id: string;
    garage_id: string;
    active: boolean;
  }>(`select id, garage_id, active from checkin_tokens where token=$1`, [token]);

  const garage = tok
    ? await sqlOne<{
        name: string;
        legal_name: string;
        short_intro: string | null;
        opening_hours: string | null;
        logo_url: string | null;
      }>(`select name, legal_name, short_intro, opening_hours, logo_url from garages where id=$1`, [
        tok.garage_id,
      ])
    : null;

  if (!tok?.active || !garage) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-semibold">Anmeldung ungültig</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Der QR-Link ist nicht aktiv oder abgelaufen.
        </p>
      </div>
    );
  }

  if (sp.ok) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        {garage.logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={garage.logo_url} alt="" className="mx-auto mb-4 h-12" />
        ) : null}
        <h1 className="font-display text-2xl font-semibold">Danke!</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Ihre Anmeldung ist eingegangen. Das Team meldet sich gleich.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <div className="panel">
        {garage.logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={garage.logo_url} alt="" className="mb-3 h-12" />
        ) : null}
        <p className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
          Empfang
        </p>
        <h1 className="font-display text-2xl font-semibold">{garage.name}</h1>
        {garage.short_intro ? (
          <p className="mt-2 text-sm text-[var(--muted)]">{garage.short_intro}</p>
        ) : null}
        {garage.opening_hours ? (
          <p className="mt-1 text-xs text-[var(--muted)]">{garage.opening_hours}</p>
        ) : null}

        <form action={publicCheckinAction} className="mt-6 space-y-3">
          <input type="hidden" name="token" value={token} />
          <label className="block text-sm">
            Vorname
            <input className="input mt-1" name="first_name" required />
          </label>
          <label className="block text-sm">
            Nachname
            <input className="input mt-1" name="last_name" required />
          </label>
          <label className="block text-sm">
            Telefon
            <input className="input mt-1" name="phone" type="tel" placeholder="+41 …" />
          </label>
          <label className="block text-sm">
            E-Mail
            <input className="input mt-1" name="email" type="email" />
          </label>
          <p className="text-xs text-[var(--muted)]">Telefon und/oder E-Mail nötig.</p>
          <label className="block text-sm">
            Kennzeichen (optional)
            <input className="input mt-1" name="plate" />
          </label>
          <label className="block text-sm">
            Besuchsgrund
            <input
              className="input mt-1"
              name="visit_reason"
              placeholder="Service, Offerte, Abholung…"
            />
          </label>
          <button className="btn-primary w-full" type="submit">
            Anmelden
          </button>
        </form>
      </div>
    </div>
  );
}
