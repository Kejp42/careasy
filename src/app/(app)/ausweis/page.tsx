import Link from "next/link";
import { AreaTabs, FAHRZEUGE_TABS } from "@/components/AreaTabs";
import { PageHeader, Empty, StatusBadge } from "@/components/ui";
import { saveRegistrationScanAction } from "@/lib/actions/registration";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatDateTime } from "@/lib/format";

export default async function AusweisPage() {
  const session = await requireSession();
  const vehicles = await sql<{ id: string; plate: string; make: string; model: string; vin: string | null }>(
    `select id, plate, make, model, vin from vehicles where garage_id=$1 order by plate`,
    [session.garageId],
  );
  const scans = await sql<{
    id: string;
    status: string;
    created_at: string;
    raw_fields_json: string | null;
  }>(
    `select id, status, created_at::text, raw_fields_json from registration_scans
     where garage_id=$1 order by created_at desc limit 20`,
    [session.garageId],
  );

  return (
    <div>
      <PageHeader
        title="Fahrzeugausweis"
        subtitle="Ausweisfoto oder manuell · Prüfung · gleiche Fahrzeugakte"
        actions={
          <Link className="btn-secondary" href="/bestand/neu">
            Manuell erfassen
          </Link>
        }
      />
      <AreaTabs items={FAHRZEUGE_TABS} activeHref="/ausweis" />
      <form action={saveRegistrationScanAction} className="panel grid gap-3 md:grid-cols-2">
        <label className="text-sm md:col-span-2">
          Bild-URL (Demo/Upload-Pfad)
          <input className="input mt-1" name="image_url" placeholder="/demo/ausweis-beispiel.svg" defaultValue="/demo/ausweis-beispiel.svg" />
        </label>
        <label className="text-sm">
          Bestehendes Fahrzeug (optional)
          <select className="input mt-1" name="vehicle_id" defaultValue="">
            <option value="">– neu / später zuordnen –</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.plate} · {v.make} {v.model}
              </option>
            ))}
          </select>
        </label>
        <div className="text-sm text-[var(--muted)] self-end">
          Lesbare Felder übernehmen; unsichere Checkboxen setzen.
        </div>
        <input className="input" name="make" placeholder="Marke" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="uncertain" value="make" /> unsicher</label>
        <input className="input" name="model" placeholder="Typ/Modell" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="uncertain" value="model" /> unsicher</label>
        <input className="input" name="plate" placeholder="Kennzeichen" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="uncertain" value="plate" /> unsicher</label>
        <input className="input" name="vin" placeholder="VIN" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="uncertain" value="vin" /> unsicher</label>
        <input className="input" name="stammnummer" placeholder="Stammnummer" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="uncertain" value="stammnummer" /> unsicher</label>
        <input className="input" name="first_registration" type="date" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="uncertain" value="first_registration" /> unsicher</label>
        <p className="text-xs text-[var(--muted)] md:col-span-2">
          km / Preis / Ausstattung separat erfassen. Ausweis intern; bestätigte Daten ohne dauerhafte Ablage möglich.
        </p>
        <button className="btn-primary md:col-span-2" type="submit">Scan speichern zur Kontrolle</button>
      </form>

      <section className="mt-6 panel">
        <h3 className="mb-3 text-sm font-semibold uppercase text-[var(--muted)]">Letzte Scans</h3>
        {scans.length === 0 ? (
          <Empty>Keine Scans.</Empty>
        ) : (
          <ul className="space-y-2 text-sm">
            {scans.map((s) => {
              let label = s.id;
              try {
                const f = JSON.parse(s.raw_fields_json || "{}");
                label = [f.plate, f.make, f.model].filter(Boolean).join(" · ") || label;
              } catch { /* ignore */ }
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-2">
                  <Link className="font-medium text-[var(--accent)]" href={`/ausweis/${s.id}`}>
                    {label}
                  </Link>
                  <StatusBadge>{s.status}</StatusBadge>
                  <span className="text-[var(--muted)]">{formatDateTime(s.created_at)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
