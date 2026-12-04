import Link from "next/link";
import { PageHeader, Field } from "@/components/ui";
import { PriceSuggestionPanel } from "@/components/PriceSuggestionPanel";
import { createOfferAction } from "@/lib/actions/offers";
import { requireSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
import { customerDisplayName } from "@/lib/format";
import { getActiveTemplates, suggestPrice, templateLabel } from "@/lib/pricing";

export default async function NeueOffertePage({
  searchParams,
}: {
  searchParams: Promise<{
    customer_id?: string;
    vehicle_id?: string;
    template?: string;
  }>;
}) {
  const session = await requireSession();
  const params = await searchParams;
  const templates = await getActiveTemplates(session.garageId);
  const templateCode = params.template || templates[0]?.code || "";

  const customers = await sql<{
    id: string;
    customer_type: string;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
  }>(
    `select id, customer_type, company_name, first_name, last_name
     from customers where garage_id = $1 order by coalesce(company_name, last_name)`,
    [session.garageId],
  );
  const vehicles = await sql<{
    id: string;
    customer_id: string;
    plate: string;
    make: string;
    model: string;
    year: number | null;
  }>(
    `select id, customer_id, plate, make, model, year from vehicles
     where garage_id = $1 order by plate`,
    [session.garageId],
  );

  const selectedVehicleId = params.vehicle_id || vehicles[0]?.id;
  const vehicle =
    vehicles.find((v) => v.id === selectedVehicleId) ||
    (selectedVehicleId
      ? await sqlOne<{
          id: string;
          make: string;
          model: string;
          year: number | null;
          plate: string;
        }>(`select id, make, model, year, plate from vehicles where id = $1 and garage_id = $2`, [
          selectedVehicleId,
          session.garageId,
        ])
      : null);

  const suggestion = templateCode
    ? await suggestPrice({
        garageId: session.garageId,
        templateCode,
        vehicle: vehicle || undefined,
      })
    : null;

  const tpl = templates.find((t) => t.code === templateCode);
  const defaultPrice =
    suggestion?.suggested != null
      ? suggestion.suggested
      : tpl?.guideline_price != null
        ? Number(tpl.guideline_price)
        : "";

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <PageHeader
        title="Neue Offerte"
        subtitle="Kunde / Fahrzeug → Leistung → Positionen / Preis → Speichern (PDF danach)"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link className="btn-secondary" href="/offerten/vorlagen">
              Vorlagen
            </Link>
            <Link className="btn-secondary" href="/offerten">
              Abbrechen
            </Link>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {templates.map((t) => (
          <Link
            key={t.code}
            className={templateCode === t.code ? "btn-primary" : "btn-secondary"}
            href={`/offerten/neu?template=${t.code}${
              params.customer_id ? `&customer_id=${params.customer_id}` : ""
            }${selectedVehicleId ? `&vehicle_id=${selectedVehicleId}` : ""}`}
          >
            {t.name}
          </Link>
        ))}
      </div>

      {suggestion ? <div className="mb-4"><PriceSuggestionPanel suggestion={suggestion} /></div> : null}

      <form action={createOfferAction} className="panel max-w-4xl space-y-4">
        <input type="hidden" name="template_code" value={templateCode} />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block text-[var(--muted)]">Kunde</span>
            <select
              className="field"
              name="customer_id"
              required
              defaultValue={params.customer_id || customers[0]?.id}
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {customerDisplayName(c)}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-[var(--muted)]">Fahrzeug</span>
            <select
              className="field"
              name="vehicle_id"
              required
              defaultValue={selectedVehicleId}
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plate} · {v.make} {v.model}
                  {v.year ? ` (${v.year})` : ""}
                </option>
              ))}
            </select>
          </label>
          <Field
            label="Leistung"
            name="service_label"
            required
            defaultValue={templateLabel(templateCode)}
          />
          <Field label="Titel" name="title" defaultValue={templateLabel(templateCode)} />
          <Field label="Offerten-Datum" name="offer_date" type="date" defaultValue={today} />
          <Field label="MWST %" name="vat_rate" type="number" defaultValue={8.1} />
          <Field
            label="Fahrzeugmerkmale"
            name="vehicle_features"
            defaultValue={
              vehicle
                ? `${vehicle.make} ${vehicle.model}${vehicle.year ? `, Bj. ${vehicle.year}` : ""}`
                : ""
            }
          />
          <Field
            label="Arbeitszeit (Min.)"
            name="labor_minutes"
            type="number"
            defaultValue={tpl?.typical_labor_min ?? ""}
          />
          <Field
            label="Teilekosten CHF"
            name="parts_cost"
            type="number"
            defaultValue={
              tpl?.typical_parts_cost != null ? Number(tpl.typical_parts_cost) : 0
            }
          />
          <Field label="Rabatt CHF" name="discount_amount" type="number" defaultValue={0} />
          <Field
            label="Finaler Preis CHF (Netto vor MWST)"
            name="final_price"
            type="number"
            defaultValue={defaultPrice}
          />
        </div>

        <div>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Positionen (optional zusätzlich)
          </h3>
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-8">
              <label className="block text-sm sm:col-span-3">
                <span className="mb-1 block text-[var(--muted)]">Beschreibung</span>
                <input
                  className="field"
                  name="item_description"
                  defaultValue={templateLabel(templateCode)}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-[var(--muted)]">Menge</span>
                <input className="field" name="item_qty" type="number" step="0.1" defaultValue={1} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-[var(--muted)]">Einheit</span>
                <input className="field" name="item_unit" defaultValue="Pauschale" />
              </label>
              <label className="block text-sm sm:col-span-3">
                <span className="mb-1 block text-[var(--muted)]">Preis CHF</span>
                <input
                  className="field"
                  name="item_price"
                  type="number"
                  step="0.05"
                  defaultValue={defaultPrice}
                />
              </label>
            </div>
            {[2, 3].map((i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-8">
                <label className="block text-sm sm:col-span-3">
                  <span className="mb-1 block text-[var(--muted)]">Beschreibung</span>
                  <input className="field" name="item_description" />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-[var(--muted)]">Menge</span>
                  <input className="field" name="item_qty" type="number" step="0.1" defaultValue={1} />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-[var(--muted)]">Einheit</span>
                  <input className="field" name="item_unit" defaultValue="Stk" />
                </label>
                <label className="block text-sm sm:col-span-3">
                  <span className="mb-1 block text-[var(--muted)]">Preis CHF</span>
                  <input className="field" name="item_price" type="number" step="0.05" />
                </label>
              </div>
            ))}
          </div>
        </div>

        <label className="block text-sm">
          <span className="mb-1 block text-[var(--muted)]">Notizen</span>
          <textarea className="field" name="notes" rows={2} />
        </label>

        <p className="text-xs text-[var(--muted)]">
          Der finale Preis wird von Mitarbeitenden gesetzt. Spätere Preisvorschläge ändern
          diese Offerte nicht.
        </p>
        <button className="btn-primary" type="submit">
          Offerte speichern (Status offen)
        </button>
      </form>
    </div>
  );
}
