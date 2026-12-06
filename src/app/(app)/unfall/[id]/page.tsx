import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, StatusBadge } from "@/components/ui";
import {
  addAccidentPartAction,
  addAccidentWorkAction,
  upsertAccidentCaseAction,
  upsertSalesDossierAction,
} from "@/lib/actions/accident";
import { summarizeWorks, workLineTotal } from "@/lib/accident";
import { requireSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
import { formatChf, formatDate } from "@/lib/format";

export default async function UnfallaktePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const c = await sqlOne<{
    id: string;
    title: string;
    event_date: string | null;
    source: string | null;
    status: string;
    open_questions: string | null;
    inventory_vehicle_id: string | null;
    purchase_candidate_id: string | null;
  }>(`select * from accident_cases where id=$1 and garage_id=$2`, [
    id,
    session.garageId,
  ]);
  if (!c) notFound();

  const vehicle = c.inventory_vehicle_id
    ? await sqlOne<{
        make: string;
        model: string;
        plate: string | null;
        purchase_price: string | null;
        sale_price: string | null;
        asking_price: string | null;
      }>(
        `select make, model, plate, purchase_price, sale_price, asking_price
         from inventory_vehicles where id=$1 and garage_id=$2`,
        [c.inventory_vehicle_id, session.garageId],
      )
    : null;

  const parts = await sql<{
    id: string;
    part_name: string;
    position_note: string | null;
    condition_note: string | null;
    open_question: string | null;
  }>(
    `select * from accident_parts where accident_case_id=$1 and garage_id=$2 order by part_name`,
    [id, session.garageId],
  );

  const works = await sql<{
    id: string;
    work_date: string | null;
    description: string;
    parts_cost: string;
    material_cost: string;
    labor_hours: string;
    labor_rate: string;
    external_invoice: string;
    estimated: boolean;
    photo_before: string | null;
    photo_after: string | null;
    work_order_id: string | null;
  }>(
    `select * from accident_works where accident_case_id=$1 and garage_id=$2 order by work_date nulls last, created_at`,
    [id, session.garageId],
  );

  const internalOrders = c.inventory_vehicle_id
    ? await sql<{ id: string; number: string; title: string; allocated_cost: string | null }>(
        `select id, number, title, allocated_cost::text from work_orders
         where garage_id=$1 and inventory_vehicle_id=$2 and is_internal=true
         order by created_at desc`,
        [session.garageId, c.inventory_vehicle_id],
      )
    : [];

  const sum = summarizeWorks(works);
  const dossier = c.inventory_vehicle_id
    ? await sqlOne<{ id: string; status: string }>(
        `select id, status from sales_dossiers where inventory_vehicle_id=$1 and garage_id=$2`,
        [c.inventory_vehicle_id, session.garageId],
      )
    : null;

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <PageHeader
        title={c.title}
        subtitle="Schadenereignis · Bauteile · Arbeiten · Kosten nur einmal"
        actions={
          <div className="flex flex-wrap gap-2">
            {c.inventory_vehicle_id ? (
              <Link className="btn-secondary" href={`/bestand/${c.inventory_vehicle_id}`}>
                Bestand
              </Link>
            ) : null}
            {dossier ? (
              <Link className="btn-primary" href={`/dossier/${dossier.id}`}>
                Verkaufsdossier
              </Link>
            ) : null}
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <StatusBadge tone="warn">{c.status}</StatusBadge>
        {vehicle ? (
          <StatusBadge>
            {vehicle.make} {vehicle.model}
            {vehicle.plate ? ` · ${vehicle.plate}` : ""}
          </StatusBadge>
        ) : null}
        <StatusBadge tone="ok">Ist-Kosten {formatChf(sum.actual)}</StatusBadge>
        <StatusBadge>Schätzung offen {formatChf(sum.estimated)}</StatusBadge>
      </div>

      <form action={upsertAccidentCaseAction} className="panel mb-4 grid gap-3 md:grid-cols-2">
        <input type="hidden" name="accident_case_id" value={c.id} />
        {c.inventory_vehicle_id ? (
          <input type="hidden" name="inventory_vehicle_id" value={c.inventory_vehicle_id} />
        ) : null}
        <label className="text-sm md:col-span-2">
          Titel
          <input className="input mt-1" name="title" defaultValue={c.title} required />
        </label>
        <label className="text-sm">
          Schadenereignis (Datum)
          <input
            className="input mt-1"
            name="event_date"
            type="date"
            defaultValue={c.event_date ? String(c.event_date).slice(0, 10) : ""}
          />
        </label>
        <label className="text-sm">
          Quelle
          <input className="input mt-1" name="source" defaultValue={c.source || ""} />
        </label>
        <label className="text-sm">
          Status
          <select className="input mt-1" name="status" defaultValue={c.status}>
            <option value="offen">Offen</option>
            <option value="in_reparatur">In Reparatur</option>
            <option value="abgeschlossen">Abgeschlossen</option>
          </select>
        </label>
        <label className="text-sm md:col-span-2">
          Offene Fragen
          <textarea className="input mt-1" name="open_questions" rows={2} defaultValue={c.open_questions || ""} />
        </label>
        <button className="btn-secondary" type="submit">
          Akte speichern
        </button>
      </form>

      <section className="panel mb-4 space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
          Bauteile / Position / Zustand
        </h3>
        <ul className="space-y-2 text-sm">
          {parts.map((p) => (
            <li key={p.id} className="border border-[var(--line)] bg-[var(--soft)] p-3">
              <div className="font-medium">{p.part_name}</div>
              <div className="text-[var(--muted)]">
                Position: {p.position_note || "–"} · Zustand: {p.condition_note || "–"}
              </div>
              {p.open_question ? (
                <div className="mt-1 text-[var(--warn)]">Offen: {p.open_question}</div>
              ) : null}
            </li>
          ))}
        </ul>
        <form action={addAccidentPartAction} className="grid gap-2 border-t border-[var(--line)] pt-3 md:grid-cols-2">
          <input type="hidden" name="accident_case_id" value={c.id} />
          <input className="input" name="part_name" placeholder="Bauteil *" required />
          <input className="input" name="position_note" placeholder="Position" />
          <input className="input" name="condition_note" placeholder="Zustand" />
          <input className="input" name="open_question" placeholder="Offene Frage" />
          <button className="btn-secondary md:col-span-2" type="submit">
            Bauteil hinzufügen
          </button>
        </form>
      </section>

      <section className="panel mb-4 space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
          Arbeiten (Vorher/Nachher, Teile, Material, Zeit, Fremd)
        </h3>
        <div className="overflow-x-auto">
          <table className="table text-sm">
            <thead>
              <tr>
                <th>Datum</th>
                <th>Beschreibung</th>
                <th>Teile</th>
                <th>Material</th>
                <th>Arbeit</th>
                <th>Fremd</th>
                <th>Total</th>
                <th>Typ</th>
                <th>Fotos</th>
              </tr>
            </thead>
            <tbody>
              {works.map((w) => {
                const labor = Number(w.labor_hours) * Number(w.labor_rate);
                return (
                  <tr key={w.id}>
                    <td>{formatDate(w.work_date)}</td>
                    <td>
                      {w.description}
                      {w.work_order_id ? (
                        <div className="text-xs text-[var(--muted)]">
                          Auftrag{" "}
                          <Link className="text-[var(--accent)]" href={`/auftraege/${w.work_order_id}`}>
                            öffnen
                          </Link>{" "}
                          (einmal)
                        </div>
                      ) : null}
                    </td>
                    <td>{formatChf(w.parts_cost)}</td>
                    <td>{formatChf(w.material_cost)}</td>
                    <td>
                      {w.labor_hours}h × {formatChf(w.labor_rate)}
                      <div className="text-xs text-[var(--muted)]">{formatChf(labor)}</div>
                    </td>
                    <td>{formatChf(w.external_invoice)}</td>
                    <td className="font-medium">{formatChf(workLineTotal(w))}</td>
                    <td>
                      <StatusBadge tone={w.estimated ? "warn" : "ok"}>
                        {w.estimated ? "geschätzt" : "tatsächlich"}
                      </StatusBadge>
                    </td>
                    <td>
                      <div className="flex gap-1">
                        {w.photo_before ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={w.photo_before} alt="vorher" className="h-12 w-16 rounded object-cover" />
                        ) : null}
                        {w.photo_after ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={w.photo_after} alt="nachher" className="h-12 w-16 rounded object-cover" />
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-[var(--muted)]">
          Summe tatsächlich {formatChf(sum.actual)} · geschätzt {formatChf(sum.estimated)} ·
          inkl. Schätzung {formatChf(sum.totalWithEstimate)}
        </p>

        <form action={addAccidentWorkAction} className="grid gap-2 border-t border-[var(--line)] pt-3 md:grid-cols-3">
          <input type="hidden" name="accident_case_id" value={c.id} />
          <input className="input md:col-span-2" name="description" placeholder="Beschreibung *" required />
          <input className="input" name="work_date" type="date" defaultValue={today} />
          <input className="input" name="parts_cost" type="number" step="0.01" placeholder="Teile CHF" defaultValue={0} />
          <input className="input" name="material_cost" type="number" step="0.01" placeholder="Material CHF" defaultValue={0} />
          <input className="input" name="external_invoice" type="number" step="0.01" placeholder="Fremdrechnung CHF" defaultValue={0} />
          <input className="input" name="labor_hours" type="number" step="0.1" placeholder="Stunden" defaultValue={0} />
          <input className="input" name="labor_rate" type="number" step="0.01" placeholder="Satz CHF/h" defaultValue={125} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="estimated" value="1" /> Nur Schätzung
          </label>
          <select className="input md:col-span-2" name="work_order_id" defaultValue="">
            <option value="">– optional Auftrag (Kosten nur einmal) –</option>
            {internalOrders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.number} · {o.title}
                {o.allocated_cost ? ` · ${formatChf(o.allocated_cost)}` : ""}
              </option>
            ))}
          </select>
          <input className="input" name="photo_before" placeholder="Foto vorher URL" />
          <input className="input" name="photo_after" placeholder="Foto nachher URL" />
          <button className="btn-secondary md:col-span-3" type="submit">
            Arbeit erfassen
          </button>
        </form>
      </section>

      {c.inventory_vehicle_id ? (
        <form action={upsertSalesDossierAction} className="panel space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Verkaufsdossier aktualisieren
          </h3>
          <input type="hidden" name="inventory_vehicle_id" value={c.inventory_vehicle_id} />
          <input type="hidden" name="accident_case_id" value={c.id} />
          <p className="text-sm text-[var(--muted)]">
            Einkauf {formatChf(vehicle?.purchase_price)} · Ist-Kosten {formatChf(sum.actual)} ·
            Angebot {formatChf(vehicle?.sale_price || vehicle?.asking_price)}
          </p>
          <textarea
            className="input"
            name="public_summary"
            rows={4}
            defaultValue={
              parts.length
                ? `Schäden: ${parts.map((p) => p.part_name).join(", ")}.\nArbeiten dokumentiert inkl. Vorher/Nachher.\nOffen: ${c.open_questions || "–"}`
                : ""
            }
          />
          <textarea
            className="input"
            name="internal_notes"
            rows={2}
            placeholder="Interne Kosten/Margen (nicht öffentlich)"
            defaultValue={`Intern: Ist-Kosten ${formatChf(sum.actual)}, Schätzung ${formatChf(sum.estimated)}. Margen nicht öffentlich.`}
          />
          <input
            className="input"
            name="asking_price"
            type="number"
            step="0.01"
            defaultValue={vehicle?.sale_price || vehicle?.asking_price || ""}
            placeholder="Angebotspreis"
          />
          <button className="btn-primary" type="submit">
            {dossier ? "Dossier speichern" : "Verkaufsdossier erstellen"}
          </button>
        </form>
      ) : null}
    </div>
  );
}
