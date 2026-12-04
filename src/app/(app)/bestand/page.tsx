import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, StatusBadge, Empty } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
import { formatChf } from "@/lib/format";
import {
  INVENTORY_STATUS_LABELS,
  calculatedMargin,
  standDays,
  type InventoryStatus,
} from "@/lib/inventory";

function statusTone(status: string): "neutral" | "warn" | "ok" | "info" {
  if (status === "verfuegbar") return "ok";
  if (status === "in_aufbereitung") return "warn";
  if (status === "reserviert") return "info";
  return "neutral";
}

export default async function BestandPage() {
  const session = await requireSession();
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
    first_registration: string | null;
    mileage_km: number | null;
    purchase_price: string | null;
    prep_cost: string | null;
    sale_price: string | null;
    asking_price: string | null;
    status: string;
    photos: string[] | null;
    acquired_at: string | null;
  }>(
    `select * from inventory_vehicles
     where garage_id = $1
     order by
       case status
         when 'in_aufbereitung' then 1
         when 'verfuegbar' then 2
         when 'reserviert' then 3
         else 4 end,
       acquired_at desc`,
    [session.garageId],
  );

  return (
    <div>
      <PageHeader
        title="Fahrzeugbestand"
        subtitle="Fotos, Kosten, Standtage und Marge · Interessenten, Probefahrten, Verkaufsofferten"
        actions={
          <Link className="btn-primary" href="/bestand/neu">
            Fahrzeug erfassen
          </Link>
        }
      />

      {vehicles.length === 0 ? (
        <Empty>Noch keine Bestandsfahrzeuge.</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {vehicles.map((v) => {
            const photo = v.photos?.[0];
            const days = standDays(v.acquired_at);
            const margin = calculatedMargin(v);
            const label =
              INVENTORY_STATUS_LABELS[v.status as InventoryStatus] ?? v.status;
            return (
              <Link
                key={v.id}
                href={`/bestand/${v.id}`}
                className="panel block overflow-hidden p-0 transition hover:border-[var(--accent)]"
              >
                <div className="aspect-[16/10] bg-slate-100">
                  {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={photo}
                      alt={`${v.make} ${v.model}`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-[var(--muted)]">
                      Kein Foto
                    </div>
                  )}
                </div>
                <div className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-display text-lg font-semibold">
                        {v.make} {v.model}
                      </div>
                      <div className="text-sm text-[var(--muted)]">
                        {[v.plate, v.year ? `Bj. ${v.year}` : null, v.mileage_km != null ? `${v.mileage_km.toLocaleString("de-CH")} km` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </div>
                    <StatusBadge tone={statusTone(v.status)}>{label}</StatusBadge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <div className="text-[var(--muted)]">Verkauf</div>
                      <div className="font-medium">
                        {formatChf(v.sale_price ?? v.asking_price)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[var(--muted)]">Marge</div>
                      <div className="font-medium">
                        {margin != null ? formatChf(margin) : "–"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[var(--muted)]">Standtage</div>
                      <div className="font-medium">{days != null ? days : "–"}</div>
                    </div>
                    <div>
                      <div className="text-[var(--muted)]">Aufbereitung</div>
                      <div className="font-medium">{formatChf(v.prep_cost)}</div>
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
