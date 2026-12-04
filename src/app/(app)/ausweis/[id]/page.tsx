import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, StatusBadge } from "@/components/ui";
import { confirmRegistrationScanAction } from "@/lib/actions/registration";
import { requireSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
import { customerDisplayName } from "@/lib/format";

export default async function AusweisDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const scan = await sqlOne<{
    id: string;
    status: string;
    image_url: string | null;
    raw_fields_json: string | null;
    uncertain_fields: string[] | null;
    vehicle_id: string | null;
  }>(`select * from registration_scans where id=$1 and garage_id=$2`, [
    id,
    session.garageId,
  ]);
  if (!scan) notFound();

  const fields = JSON.parse(scan.raw_fields_json || "{}") as Record<string, string>;
  const uncertain = new Set(scan.uncertain_fields || []);
  const customers = await sql<{
    id: string;
    customer_type: string;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
  }>(
    `select id, customer_type, company_name, first_name, last_name from customers
     where garage_id=$1 order by coalesce(company_name, last_name)`,
    [session.garageId],
  );

  const match = fields.vin || fields.stammnummer
    ? await sqlOne<{ id: string; plate: string; make: string; model: string }>(
        `select id, plate, make, model from vehicles
         where garage_id=$1 and (
           ($2 <> '' and vin=$2) or ($3 <> '' and stammnummer=$3)
         ) limit 1`,
        [session.garageId, fields.vin || "", fields.stammnummer || ""],
      )
    : null;

  return (
    <div>
      <PageHeader
        title="Ausweis prüfen"
        subtitle="Bild + Werte · unsichere Felder markiert · bestätigen"
        actions={<Link className="btn-secondary" href="/ausweis">Zurück</Link>}
      />
      <div className="mb-3 flex gap-2">
        <StatusBadge>{scan.status}</StatusBadge>
        {match ? (
          <StatusBadge tone="info">
            Treffer: {match.plate} {match.make} {match.model}
          </StatusBadge>
        ) : (
          <StatusBadge>Kein VIN/Stammnummer-Treffer</StatusBadge>
        )}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="panel">
          {scan.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={scan.image_url} alt="Ausweis" className="w-full rounded-lg bg-slate-100" />
          ) : (
            <p className="text-sm text-[var(--muted)]">Kein Bild (nach Bestätigung ggf. entfernt).</p>
          )}
        </div>
        <div className="panel space-y-2 text-sm">
          {Object.entries(fields).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-2 border-b border-[var(--line)] py-1">
              <span className="text-[var(--muted)]">{k}</span>
              <span className={uncertain.has(k) ? "text-amber-800 font-medium" : ""}>
                {v || "–"} {uncertain.has(k) ? "(unsicher)" : ""}
              </span>
            </div>
          ))}
          {scan.status === "entwurf" ? (
            <form action={confirmRegistrationScanAction} className="space-y-2 pt-3">
              <input type="hidden" name="scan_id" value={scan.id} />
              {match ? (
                <>
                  <input type="hidden" name="apply_to_vehicle" value="1" />
                  <p className="text-[var(--muted)]">Bestehendes Fahrzeug wird ergänzt.</p>
                </>
              ) : (
                <>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="create_new" value="1" defaultChecked />
                    Neues Fahrzeug anlegen
                  </label>
                  <select className="input" name="customer_id" required>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {customerDisplayName(c)}
                      </option>
                    ))}
                  </select>
                </>
              )}
              <label className="flex items-center gap-2">
                <input type="checkbox" name="keep_image" value="1" />
                Ausweisbild dauerhaft behalten (sonst nur bestätigte Daten)
              </label>
              <button className="btn-primary" type="submit">
                Bestätigen
              </button>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
}
