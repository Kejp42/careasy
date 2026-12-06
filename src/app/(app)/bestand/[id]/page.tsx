import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, StatusBadge } from "@/components/ui";
import {
  addProspectAction,
  createInternalWorkOrderAction,
  createSalesOfferAction,
  scheduleTestDriveAction,
  updateInventoryVehicleAction,
} from "@/lib/actions/inventory";
import { requireSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
import { formatChf, formatDate, formatDateTime } from "@/lib/format";
import {
  INVENTORY_STATUS_LABELS,
  TAX_REGIME_LABELS,
  calculatedMargin,
  standDays,
  type InventoryStatus,
} from "@/lib/inventory";

export default async function BestandDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ probefahrt?: string; verkauf?: string; from?: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const sp = await searchParams;
  const backHref =
    sp.from && sp.from.startsWith("/") ? sp.from : "/bestand";
  const showSale = sp.verkauf === "1";

  const garage = await sqlOne<{ modules_inventory: boolean; default_vat_rate: string }>(
    `select modules_inventory, default_vat_rate from garages where id = $1`,
    [session.garageId],
  );
  if (!garage?.modules_inventory) notFound();

  const v = await sqlOne<{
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
    color: string | null;
    vin: string | null;
    notes: string | null;
  }>(`select * from inventory_vehicles where id = $1 and garage_id = $2`, [
    id,
    session.garageId,
  ]);
  if (!v) notFound();

  const prospects = await sql<{
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    email: string | null;
    phone: string | null;
    status: string;
    notes: string | null;
  }>(
    `select * from inventory_prospects
     where inventory_vehicle_id = $1 and garage_id = $2
     order by created_at desc`,
    [id, session.garageId],
  );

  const testDrives = await sql<{
    id: string;
    title: string;
    starts_at: string;
    ends_at: string;
    employee_name: string | null;
  }>(
    `select a.id, a.title, a.starts_at, a.ends_at, e.full_name as employee_name
     from appointments a
     left join employees e on e.id = a.employee_id
     where a.garage_id = $1 and a.inventory_vehicle_id = $2 and a.kind = 'probefahrt'
     order by a.starts_at desc`,
    [session.garageId, id],
  );

  const salesOffers = await sql<{
    id: string;
    number: string;
    status: string;
    sale_price: string;
    total: string;
    title: string;
  }>(
    `select id, number, status, sale_price, total, title from sales_offers
     where inventory_vehicle_id = $1 and garage_id = $2
     order by created_at desc`,
    [id, session.garageId],
  );

  const internalOrders = await sql<{
    id: string;
    number: string;
    title: string;
    status: string;
    allocated_cost: string | null;
  }>(
    `select id, number, title, status, allocated_cost from work_orders
     where inventory_vehicle_id = $1 and garage_id = $2 and is_internal = true
     order by created_at desc`,
    [id, session.garageId],
  );

  const accidentCase = await sqlOne<{ id: string; title: string; status: string }>(
    `select id, title, status from accident_cases
     where inventory_vehicle_id=$1 and garage_id=$2
     order by created_at desc limit 1`,
    [id, session.garageId],
  ).catch(() => null);
  const dossier = await sqlOne<{ id: string; status: string }>(
    `select id, status from sales_dossiers
     where inventory_vehicle_id=$1 and garage_id=$2 limit 1`,
    [id, session.garageId],
  ).catch(() => null);

  const employees = await sql<{ id: string; full_name: string }>(
    `select id, full_name from employees where garage_id = $1 and active = true order by full_name`,
    [session.garageId],
  );
  const resources = await sql<{ id: string; name: string }>(
    `select id, name from resources where garage_id = $1 and active = true order by name`,
    [session.garageId],
  );

  const days = standDays(v.acquired_at);
  const margin = calculatedMargin(v);
  const photo = v.photos?.[0];
  const today = new Date().toISOString().slice(0, 10);

  const openInternal = internalOrders.filter((o) => o.status !== "abgeholt");
  const saleReady =
    v.status === "verfuegbar" || v.status === "reserviert" || showSale;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${v.make} ${v.model}`}
        subtitle={[v.plate, v.year ? `Bj. ${v.year}` : null]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <Link className="btn-secondary" href={backHref}>
            Zurück zur Liste
          </Link>
        }
      />

      {sp.probefahrt === "ok" ? (
        <p className="flash">Probefahrt im Kalender eingetragen.</p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge>
          {INVENTORY_STATUS_LABELS[v.status as InventoryStatus] ?? v.status}
        </StatusBadge>
        <span className="text-sm text-[var(--muted)]">
          Standzeit {days != null ? `${days} Tage` : "–"}
        </span>
        {openInternal.length > 0 ? (
          <StatusBadge>
            Offene Arbeit: {openInternal[0].title}
          </StatusBadge>
        ) : null}
      </div>

      <section className="border border-[var(--line)] p-4">
        <h3 className="mb-2 text-base font-semibold">
          {openInternal.length > 0
            ? "Arbeit öffnen"
            : saleReady
              ? "Verkauf vorbereiten"
              : "Nächster Schritt"}
        </h3>
        {openInternal.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/auftraege/${openInternal[0].id}`}
              className="btn-primary"
            >
              Auftrag {openInternal[0].number}
            </Link>
            {accidentCase ? (
              <Link className="btn-secondary" href={`/unfall/${accidentCase.id}`}>
                Unfallakte
              </Link>
            ) : null}
          </div>
        ) : saleReady ? (
          <div className="space-y-4">
            <p className="text-sm text-[var(--muted)]">
              Käufer und Preis wählen · Vorschau ohne interne Kosten · speichern
            </p>
            <form
              action={createSalesOfferAction}
              className="grid gap-3 sm:grid-cols-2"
              id="verkauf"
            >
              <input type="hidden" name="inventory_vehicle_id" value={v.id} />
              <label className="text-sm sm:col-span-2">
                <span className="mb-1 block text-[var(--muted)]">Käufer</span>
                <select
                  className="field"
                  name="prospect_id"
                  required={prospects.length > 0}
                  defaultValue={prospects[0]?.id || ""}
                >
                  <option value="">
                    {prospects.length > 0 ? "Käufer wählen" : "Zuerst Interessent erfassen"}
                  </option>
                  {prospects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {[p.first_name, p.last_name].filter(Boolean).join(" ") ||
                        p.company_name ||
                        p.email ||
                        p.id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="mb-1 block text-[var(--muted)]">Preis CHF</span>
                <input
                  className="field"
                  name="sale_price"
                  type="number"
                  step="0.01"
                  required
                  defaultValue={v.sale_price ?? v.asking_price ?? ""}
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block text-[var(--muted)]">MWST %</span>
                <input
                  className="field"
                  name="vat_rate"
                  type="number"
                  step="0.01"
                  defaultValue={garage.default_vat_rate}
                />
              </label>
              <label className="text-sm sm:col-span-2">
                <span className="mb-1 block text-[var(--muted)]">Steuerregime</span>
                <select className="field" name="tax_regime" defaultValue="normal">
                  {Object.entries(TAX_REGIME_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="hint-box sm:col-span-2">
                <p className="mb-1 font-medium text-[var(--ink)]">Vorschau für Käufer</p>
                <p>
                  {v.make} {v.model}
                  {v.plate ? ` · ${v.plate}` : ""} ·{" "}
                  {formatChf(v.sale_price ?? v.asking_price)}
                </p>
                <p className="mt-1">
                  Freigegebene Unterlagen
                  {dossier ? (
                    <>
                      {" "}
                      ·{" "}
                      <Link href={`/dossier/${dossier.id}`} className="btn-link">
                        Verkaufsdossier
                      </Link>
                    </>
                  ) : (
                    " · noch kein Dossier"
                  )}
                  {accidentCase ? (
                    <>
                      {" "}
                      ·{" "}
                      <Link href={`/unfall/${accidentCase.id}`} className="btn-link">
                        Unfallakte
                      </Link>
                    </>
                  ) : null}
                </p>
                <p className="mt-1 text-xs">
                  Interne Kosten und Marge (
                  {margin != null ? formatChf(margin) : "–"}) nur in der Akte.
                </p>
              </div>
              <button className="btn-primary sm:col-span-2" type="submit">
                Verkaufsübersicht speichern
              </button>
            </form>
            {prospects.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">
                Noch kein Käufer – unten Interessent hinzufügen, dann hier zuordnen.
              </p>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-[var(--muted)]">
            Status und Stammdaten unten pflegen.
          </p>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel overflow-hidden p-0">
          <div className="aspect-[16/10] bg-[var(--soft)]">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-[var(--muted)]">
                Kein Foto
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 p-4 text-sm">
            <div>
              <div className="text-[var(--muted)]">Erstzulassung</div>
              <div>{formatDate(v.first_registration)}</div>
            </div>
            <div>
              <div className="text-[var(--muted)]">km</div>
              <div>
                {v.mileage_km != null
                  ? v.mileage_km.toLocaleString("de-CH")
                  : "–"}
              </div>
            </div>
            <div>
              <div className="text-[var(--muted)]">Einkauf</div>
              <div>{formatChf(v.purchase_price)}</div>
            </div>
            <div>
              <div className="text-[var(--muted)]">Aufbereitung</div>
              <div>{formatChf(v.prep_cost)}</div>
            </div>
            <div>
              <div className="text-[var(--muted)]">Verkaufspreis</div>
              <div className="font-medium">
                {formatChf(v.sale_price ?? v.asking_price)}
              </div>
            </div>
            <div>
              <div className="text-[var(--muted)]">Eingekauft am</div>
              <div>{formatDate(v.acquired_at)}</div>
            </div>
          </div>
        </section>

        <form action={updateInventoryVehicleAction} className="panel grid gap-3 md:grid-cols-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)] md:col-span-2">
            Stammdaten / Preise
          </h3>
          <input type="hidden" name="inventory_vehicle_id" value={v.id} />
          <label className="text-sm">
            Marke
            <input className="input mt-1" name="make" defaultValue={v.make} required />
          </label>
          <label className="text-sm">
            Modell
            <input className="input mt-1" name="model" defaultValue={v.model} required />
          </label>
          <label className="text-sm">
            Kennzeichen
            <input className="input mt-1" name="plate" defaultValue={v.plate ?? ""} />
          </label>
          <label className="text-sm">
            Status
            <select className="input mt-1" name="status" defaultValue={v.status}>
              <option value="in_aufbereitung">In Aufbereitung</option>
              <option value="verfuegbar">Verfügbar</option>
              <option value="reserviert">Reserviert</option>
              <option value="verkauft">Verkauft</option>
            </select>
          </label>
          <label className="text-sm">
            Baujahr
            <input className="input mt-1" name="year" type="number" defaultValue={v.year ?? ""} />
          </label>
          <label className="text-sm">
            Erstzulassung
            <input
              className="input mt-1"
              name="first_registration"
              type="date"
              defaultValue={
                v.first_registration
                  ? String(v.first_registration).slice(0, 10)
                  : ""
              }
            />
          </label>
          <label className="text-sm">
            km
            <input
              className="input mt-1"
              name="mileage_km"
              type="number"
              defaultValue={v.mileage_km ?? ""}
            />
          </label>
          <label className="text-sm">
            Farbe
            <input className="input mt-1" name="color" defaultValue={v.color ?? ""} />
          </label>
          <label className="text-sm">
            Einkaufspreis
            <input
              className="input mt-1"
              name="purchase_price"
              type="number"
              step="0.01"
              defaultValue={v.purchase_price ?? ""}
            />
          </label>
          <label className="text-sm">
            Aufbereitungskosten
            <input
              className="input mt-1"
              name="prep_cost"
              type="number"
              step="0.01"
              defaultValue={v.prep_cost ?? 0}
            />
          </label>
          <label className="text-sm">
            Verkaufspreis
            <input
              className="input mt-1"
              name="sale_price"
              type="number"
              step="0.01"
              defaultValue={v.sale_price ?? v.asking_price ?? ""}
            />
          </label>
          <label className="text-sm">
            VIN
            <input className="input mt-1" name="vin" defaultValue={v.vin ?? ""} />
          </label>
          <label className="text-sm md:col-span-2">
            Notizen
            <textarea className="input mt-1" name="notes" rows={2} defaultValue={v.notes ?? ""} />
          </label>
          <div className="md:col-span-2">
            <button className="btn-primary" type="submit">
              Speichern
            </button>
          </div>
        </form>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="panel space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Interessenten
          </h3>
          <ul className="space-y-2 text-sm">
            {prospects.map((p) => (
              <li key={p.id} className="border border-[var(--line)] p-2">
                <div className="font-medium">
                  {[p.first_name, p.last_name].filter(Boolean).join(" ") ||
                    p.company_name ||
                    "Ohne Name"}
                </div>
                <div className="text-[var(--muted)]">
                  {[p.email, p.phone, p.status].filter(Boolean).join(" · ")}
                </div>
                {p.notes ? <div className="mt-1">{p.notes}</div> : null}
              </li>
            ))}
            {prospects.length === 0 ? (
              <li className="text-[var(--muted)]">Noch keine Interessenten.</li>
            ) : null}
          </ul>
          <form action={addProspectAction} className="grid gap-2 border-t border-[var(--line)] pt-3 md:grid-cols-2">
            <input type="hidden" name="inventory_vehicle_id" value={v.id} />
            <input className="input" name="first_name" placeholder="Vorname" />
            <input className="input" name="last_name" placeholder="Nachname" />
            <input className="input" name="email" placeholder="E-Mail" />
            <input className="input" name="phone" placeholder="Telefon" />
            <input className="input md:col-span-2" name="notes" placeholder="Notiz" />
            <button className="btn-secondary md:col-span-2" type="submit">
              Interessent hinzufügen
            </button>
          </form>
        </section>

        <section className="panel space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Probefahrten (Kalender)
          </h3>
          <ul className="space-y-2 text-sm">
            {testDrives.map((t) => (
              <li key={t.id} className="border border-[var(--line)] p-2">
                <div className="font-medium">{t.title}</div>
                <div className="text-[var(--muted)]">
                  {formatDateTime(t.starts_at)} · {t.employee_name || "ohne MA"}
                </div>
              </li>
            ))}
            {testDrives.length === 0 ? (
              <li className="text-[var(--muted)]">Keine Probefahrten.</li>
            ) : null}
          </ul>
          <form action={scheduleTestDriveAction} className="grid gap-2 border-t border-[var(--line)] pt-3 md:grid-cols-2">
            <input type="hidden" name="inventory_vehicle_id" value={v.id} />
            <label className="text-sm md:col-span-2">
              Interessent für Probefahrt
              <select
                className="field mt-1"
                name="test_drive_prospect_id"
                defaultValue=""
              >
                <option value="">– optional –</option>
                {prospects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {[p.first_name, p.last_name].filter(Boolean).join(" ") || p.id}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Datum
              <input className="input mt-1" name="date" type="date" defaultValue={today} required />
            </label>
            <label className="text-sm">
              Start
              <input className="input mt-1" name="start_time" type="time" defaultValue="14:00" />
            </label>
            <label className="text-sm">
              Dauer (Min.)
              <input className="input mt-1" name="duration_min" type="number" defaultValue={60} />
            </label>
            <label className="text-sm">
              Mitarbeitende/r
              <select className="input mt-1" name="employee_id" defaultValue="">
                <option value="">–</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.full_name}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn-secondary md:col-span-2" type="submit">
              Probefahrt im Kalender eintragen
            </button>
          </form>
          <Link className="text-sm text-[var(--accent)]" href="/kalender">
            Zum Kalender →
          </Link>
        </section>

        <section className="panel space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Verkaufsofferten
          </h3>
          <ul className="space-y-2 text-sm">
            {salesOffers.map((o) => (
              <li key={o.id}>
                <Link
                  className="font-medium hover:underline"
                  href={`/bestand/verkaufsofferten/${o.id}`}
                >
                  {o.number} · {o.title}
                </Link>
                <div className="text-[var(--muted)]">
                  {o.status} · {formatChf(o.sale_price)} (Total {formatChf(o.total)})
                </div>
              </li>
            ))}
            {salesOffers.length === 0 ? (
              <li className="text-[var(--muted)]">
                Noch keine Offerten – oben Verkauf vorbereiten.
              </li>
            ) : null}
          </ul>
          {!saleReady ? (
            <Link href={`?verkauf=1`} className="btn-secondary">
              Verkauf vorbereiten
            </Link>
          ) : null}
        </section>

        <section className="panel space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Interne Werkstattaufträge
          </h3>
          <p className="text-sm text-[var(--muted)]">
            Aufbereitung u. ä. erscheinen im selben Kalender; Kosten werden dem Fahrzeug zugerechnet.
          </p>
          <ul className="space-y-2 text-sm">
            {internalOrders.map((o) => (
              <li key={o.id} className="border border-[var(--line)] p-2">
                <Link className="font-medium text-[var(--accent)]" href={`/auftraege/${o.id}`}>
                  {o.number} · {o.title}
                </Link>
                <div className="text-[var(--muted)]">
                  {o.status}
                  {o.allocated_cost != null ? ` · Kosten ${formatChf(o.allocated_cost)}` : ""}
                </div>
              </li>
            ))}
            {internalOrders.length === 0 ? (
              <li className="text-[var(--muted)]">Keine internen Aufträge.</li>
            ) : null}
          </ul>
          <form action={createInternalWorkOrderAction} className="grid gap-2 border-t border-[var(--line)] pt-3 md:grid-cols-2">
            <input type="hidden" name="inventory_vehicle_id" value={v.id} />
            <label className="text-sm md:col-span-2">
              Titel
              <input
                className="input mt-1"
                name="title"
                defaultValue={`Aufbereitung ${v.make} ${v.model}`}
                required
              />
            </label>
            <label className="text-sm">
              Kosten zurechnen (CHF)
              <input className="input mt-1" name="allocated_cost" type="number" step="0.01" defaultValue={200} />
            </label>
            <label className="text-sm">
              Datum
              <input className="input mt-1" name="date" type="date" defaultValue={today} />
            </label>
            <label className="text-sm">
              Start
              <input className="input mt-1" name="start_time" type="time" defaultValue="09:00" />
            </label>
            <label className="text-sm">
              Dauer (Min.)
              <input className="input mt-1" name="duration_min" type="number" defaultValue={120} />
            </label>
            <label className="text-sm">
              Mitarbeitende/r
              <select className="input mt-1" name="employee_id" defaultValue="">
                <option value="">–</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.full_name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Ressource
              <select className="input mt-1" name="resource_id" defaultValue="">
                <option value="">–</option>
                {resources.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn-secondary md:col-span-2" type="submit">
              Internen Auftrag + Kalendereintrag
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
