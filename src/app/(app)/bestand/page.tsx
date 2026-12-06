import Link from "next/link";
import { notFound } from "next/navigation";
import { AreaTabs, FAHRZEUGE_TABS } from "@/components/AreaTabs";
import { PageHeader, StatusBadge, Empty } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
import {
  INVENTORY_STATUS_LABELS,
  calculatedMargin,
  inventoryNextStep,
  standDays,
  type InventoryStatus,
} from "@/lib/inventory";

export default async function BestandPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; status?: string }>;
}) {
  const session = await requireSession();
  const params = await searchParams;
  const statusFilter = params.status?.trim() || "";

  const garage = await sqlOne<{ modules_inventory: boolean }>(
    `select modules_inventory from garages where id = $1`,
    [session.garageId],
  );
  if (!garage?.modules_inventory) notFound();

  const vehicles = await sql<{
    id: string;
    plate: string | null;
    make: string;
    model: string;
    year: number | null;
    mileage_km: number | null;
    purchase_price: string | null;
    prep_cost: string | null;
    sale_price: string | null;
    asking_price: string | null;
    status: string;
    acquired_at: string | null;
  }>(
    `select id, plate, make, model, year, mileage_km, purchase_price, prep_cost,
            sale_price, asking_price, status, acquired_at::text
     from inventory_vehicles
     where garage_id = $1
       ${statusFilter ? "and status = $2" : ""}
     order by
       case status
         when 'in_aufbereitung' then 1
         when 'verfuegbar' then 2
         when 'reserviert' then 3
         else 4 end,
       acquired_at desc`,
    statusFilter ? [session.garageId, statusFilter] : [session.garageId],
  );

  const meta = await Promise.all(
    vehicles.map(async (v) => {
      const [prospects, internalOpen, dossier] = await Promise.all([
        sqlOne<{ c: number }>(
          `select count(*)::int as c from inventory_prospects
           where inventory_vehicle_id = $1 and garage_id = $2`,
          [v.id, session.garageId],
        ),
        sqlOne<{ c: number }>(
          `select count(*)::int as c from work_orders
           where inventory_vehicle_id = $1 and garage_id = $2
             and is_internal = true
             and status not in ('abgeholt')`,
          [v.id, session.garageId],
        ),
        sqlOne<{ id: string }>(
          `select id from sales_dossiers
           where inventory_vehicle_id = $1 and garage_id = $2 limit 1`,
          [v.id, session.garageId],
        ).catch(() => null),
      ]);
      const days = standDays(v.acquired_at);
      const margin = calculatedMargin(v);
      const next = inventoryNextStep({
        id: v.id,
        status: v.status,
        standDays: days,
        margin,
        hasOpenInternalWork: Number(internalOpen?.c || 0) > 0,
        hasProspect: Number(prospects?.c || 0) > 0,
        hasDossier: !!dossier,
      });
      return { v, days, next };
    }),
  );

  return (
    <div>
      <PageHeader
        title="Fahrzeuge"
        subtitle="Bestand · Standzeit und Verkaufsstatus getrennt"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link className="btn-secondary" href="/ausweis">
              Ausweis erfassen
            </Link>
            <Link className="btn-primary" href="/bestand/neu">
              Manuell erfassen
            </Link>
          </div>
        }
      />

      <AreaTabs items={FAHRZEUGE_TABS} activeHref="/bestand" />

      <form method="get" className="mb-4 flex flex-wrap items-end gap-2">
        <label className="text-sm">
          <span className="mb-1 block text-[var(--muted)]">Verkaufsstatus</span>
          <select className="field" name="status" defaultValue={statusFilter}>
            <option value="">Alle</option>
            {Object.entries(INVENTORY_STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button className="btn-ghost" type="submit">
          Filtern
        </button>
        {statusFilter ? (
          <Link href="/bestand" className="btn-link text-sm">
            Zurücksetzen
          </Link>
        ) : null}
      </form>

      {meta.length === 0 ? (
        <Empty>Noch keine Bestandsfahrzeuge.</Empty>
      ) : (
        <ul className="border-t border-[var(--line)]">
          {meta.map(({ v, days, next }) => {
            const label =
              INVENTORY_STATUS_LABELS[v.status as InventoryStatus] ?? v.status;
            const from = statusFilter
              ? `?from=${encodeURIComponent(`/bestand?status=${statusFilter}`)}`
              : "";
            return (
              <li key={v.id} className="list-row">
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/bestand/${v.id}${from}`}
                    className="font-medium hover:underline"
                  >
                    {v.make} {v.model}
                  </Link>
                  <p className="text-sm text-[var(--muted)]">
                    {[
                      v.plate,
                      v.year ? `Bj. ${v.year}` : null,
                      days != null ? `${days} Tage Standzeit` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    <StatusBadge>{label}</StatusBadge>
                    {next.checkHint ? (
                      <StatusBadge>{next.checkHint}</StatusBadge>
                    ) : null}
                  </div>
                </div>
                <Link href={next.href} className="btn-primary shrink-0">
                  {next.label}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
