import Link from "next/link";
import { PageHeader, Panel, Empty, StatusBadge } from "@/components/ui";
import {
  acceptVehicleAction,
  checkInCustomerAction,
  followUpOfferAction,
  quickPickupSmsAction,
  rescheduleAppointmentAction,
} from "@/lib/actions/heute";
import {
  createInvoiceFromWorkOrderAction,
  updateWorkOrderStatusAction,
} from "@/lib/actions/work-orders";
import { setExtraWorkApprovalAction } from "@/lib/actions/offers";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import {
  customerDisplayName,
  formatChf,
  formatTime,
  TZ,
} from "@/lib/format";
import { WORK_ORDER_STATUS_LABELS, type WorkOrderStatus } from "@/lib/types";

export default async function HeutePage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string }>;
}) {
  const session = await requireSession();
  const params = await searchParams;
  const gid = session.garageId;
  const today = new Date().toISOString().slice(0, 10);

  const [
    termine,
    inArbeit,
    freigaben,
    abholbereit,
    rueckmeldungen,
    ohneRechnung,
    offeneOfferten,
    neueAnmeldungen,
  ] = await Promise.all([
    sql<{
      id: string;
      kind: string;
      title: string;
      starts_at: string;
      ends_at: string;
      plate: string | null;
      customer_id: string | null;
      vehicle_id: string | null;
      work_order_id: string | null;
      customer_type: string | null;
      first_name: string | null;
      last_name: string | null;
      company_name: string | null;
    }>(
      `select a.id, a.kind, a.title, a.starts_at, a.ends_at,
              coalesce(v.plate, iv.plate) as plate,
              a.customer_id, a.vehicle_id, a.work_order_id,
              c.customer_type, c.first_name, c.last_name, c.company_name
       from appointments a
       left join vehicles v on v.id = a.vehicle_id
       left join inventory_vehicles iv on iv.id = a.inventory_vehicle_id
       left join customers c on c.id = a.customer_id
       where a.garage_id = $1
         and (a.starts_at at time zone $2)::date = (now() at time zone $2)::date
       order by a.starts_at`,
      [gid, TZ],
    ),
    sql<{
      id: string;
      number: string;
      title: string;
      status: WorkOrderStatus;
      plate: string | null;
      customer_id: string | null;
      vehicle_id: string | null;
    }>(
      `select w.id, w.number, w.title, w.status, v.plate, w.customer_id, w.vehicle_id
       from work_orders w
       left join vehicles v on v.id = w.vehicle_id
       where w.garage_id = $1 and w.status in ('fahrzeug_da','in_arbeit')
         and coalesce(w.is_internal,false) = false
       order by w.created_at`,
      [gid],
    ),
    sql<{
      id: string;
      number: string;
      title: string;
      plate: string | null;
      customer_id: string | null;
      vehicle_id: string | null;
      extra_work_status: string;
    }>(
      `select w.id, w.number, w.title, v.plate, w.customer_id, w.vehicle_id, w.extra_work_status
       from work_orders w
       left join vehicles v on v.id = w.vehicle_id
       where w.garage_id = $1
         and (w.status = 'wartet_freigabe' or w.needs_approval or w.extra_work_status = 'beantragt')
       order by w.created_at`,
      [gid],
    ),
    sql<{
      id: string;
      number: string;
      title: string;
      plate: string | null;
      customer_id: string | null;
      vehicle_id: string | null;
      planned_pickup_at: string | null;
    }>(
      `select w.id, w.number, w.title, v.plate, w.customer_id, w.vehicle_id, w.planned_pickup_at
       from work_orders w
       left join vehicles v on v.id = w.vehicle_id
       where w.garage_id = $1 and w.status = 'abholbereit'
       order by w.ready_at nulls last`,
      [gid],
    ),
    sql<{
      id: string;
      number: string;
      title: string;
      follow_up_due: string;
      plate: string | null;
      customer_id: string | null;
      vehicle_id: string | null;
    }>(
      `select w.id, w.number, w.title, w.follow_up_due::text, v.plate, w.customer_id, w.vehicle_id
       from work_orders w
       left join vehicles v on v.id = w.vehicle_id
       where w.garage_id = $1
         and w.follow_up_due is not null
         and w.follow_up_due <= (now() at time zone $2)::date
         and w.status not in ('abgeholt')
       order by w.follow_up_due`,
      [gid, TZ],
    ),
    sql<{
      id: string;
      number: string;
      title: string;
      plate: string | null;
      customer_id: string | null;
      vehicle_id: string | null;
    }>(
      `select w.id, w.number, w.title, v.plate, w.customer_id, w.vehicle_id
       from work_orders w
       left join vehicles v on v.id = w.vehicle_id
       where w.garage_id = $1
         and w.status = 'abgeholt'
         and w.invoice_status in ('keine','offen')
         and coalesce(w.is_internal,false) = false
       order by w.completed_at desc nulls last`,
      [gid],
    ),
    sql<{
      id: string;
      number: string;
      title: string;
      total: string;
      customer_id: string;
      vehicle_id: string;
    }>(
      `select id, number, title, total, customer_id, vehicle_id from offers
       where garage_id = $1 and status in ('offen','entwurf','gesendet')
       order by coalesce(offer_date, created_at::date) desc limit 8`,
      [gid],
    ),
    sql<{ id: string; first_name: string | null; last_name: string | null; plate: string | null; visit_reason: string | null }>(
      `select id, first_name, last_name, plate, visit_reason from checkins
       where garage_id = $1 and status = 'neu' order by created_at desc limit 10`,
      [gid],
    ).catch(() => []),
  ]);

  return (
    <div>
      <PageHeader
        title="Heute"
        subtitle="Arbeitsliste mit Direktaktionen · Einträge öffnen Kunde, Fahrzeug oder Auftrag"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/anmeldungen" className="btn-secondary">
              Neue Anmeldungen
            </Link>
            <Link href="/kalender" className="btn-secondary">
              Kalender
            </Link>
          </div>
        }
      />
      {params.ok ? (
        <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Erledigt: {params.ok}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Termine heute">
          {termine.length === 0 ? (
            <Empty>Keine Termine für heute.</Empty>
          ) : (
            <ul className="space-y-3">
              {termine.map((t) => (
                <li key={t.id} className="rounded-lg border border-[var(--line)] p-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-medium">{t.title}</div>
                      <div className="text-[var(--muted)]">
                        {formatTime(t.starts_at)} ·{" "}
                        {customerDisplayName({
                          customer_type: t.customer_type || undefined,
                          company_name: t.company_name,
                          first_name: t.first_name,
                          last_name: t.last_name,
                        })}
                        {t.plate ? ` · ${t.plate}` : ""}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-2 text-xs">
                        {t.customer_id ? (
                          <Link className="text-[var(--accent)]" href={`/kunden/${t.customer_id}`}>
                            Kunde
                          </Link>
                        ) : null}
                        {t.vehicle_id ? (
                          <Link className="text-[var(--accent)]" href={`/fahrzeuge`}>
                            Fahrzeug
                          </Link>
                        ) : null}
                        {t.work_order_id ? (
                          <Link className="text-[var(--accent)]" href={`/auftraege/${t.work_order_id}`}>
                            Auftrag
                          </Link>
                        ) : null}
                        <StatusBadge tone="info">{t.kind}</StatusBadge>
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <form action={checkInCustomerAction}>
                      <input type="hidden" name="appointment_id" value={t.id} />
                      {t.work_order_id ? (
                        <input type="hidden" name="work_order_id" value={t.work_order_id} />
                      ) : null}
                      <button className="btn-secondary px-2 py-1 text-xs" type="submit">
                        Kunde anmelden
                      </button>
                    </form>
                    {t.work_order_id ? (
                      <form action={acceptVehicleAction}>
                        <input type="hidden" name="work_order_id" value={t.work_order_id} />
                        <button className="btn-secondary px-2 py-1 text-xs" type="submit">
                          Fahrzeug annehmen
                        </button>
                      </form>
                    ) : null}
                    <details className="text-xs">
                      <summary className="cursor-pointer text-[var(--muted)]">
                        Termin verschieben
                      </summary>
                      <form action={rescheduleAppointmentAction} className="mt-2 flex flex-wrap gap-1">
                        <input type="hidden" name="appointment_id" value={t.id} />
                        <input className="input" name="date" type="date" defaultValue={today} required />
                        <input className="input" name="time" type="time" defaultValue="09:00" />
                        <input type="hidden" name="duration_min" value={60} />
                        <button className="btn-primary px-2 py-1" type="submit">
                          Speichern
                        </button>
                      </form>
                    </details>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="In Arbeit / annehmen">
          {inArbeit.length === 0 ? (
            <Empty>Aktuell nichts in Arbeit.</Empty>
          ) : (
            <ul className="space-y-3">
              {inArbeit.map((w) => (
                <li key={w.id} className="rounded-lg border border-[var(--line)] p-3 text-sm">
                  <Link className="font-medium hover:underline" href={`/auftraege/${w.id}`}>
                    {w.number} · {w.plate || "–"}
                  </Link>
                  <div className="text-[var(--muted)]">{w.title}</div>
                  <div className="mt-1 flex flex-wrap gap-2 text-xs">
                    {w.customer_id ? (
                      <Link href={`/kunden/${w.customer_id}`} className="text-[var(--accent)]">
                        Kunde
                      </Link>
                    ) : null}
                    <StatusBadge>{WORK_ORDER_STATUS_LABELS[w.status]}</StatusBadge>
                  </div>
                  {w.status === "fahrzeug_da" ? (
                    <form action={acceptVehicleAction} className="mt-2">
                      <input type="hidden" name="work_order_id" value={w.id} />
                      <button className="btn-secondary px-2 py-1 text-xs" type="submit">
                        In Arbeit nehmen
                      </button>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Freigaben" tone="warn">
          {freigaben.length === 0 ? (
            <Empty>Keine offenen Freigaben.</Empty>
          ) : (
            <ul className="space-y-3">
              {freigaben.map((w) => (
                <li key={w.id} className="rounded-lg border border-amber-200 bg-amber-50/40 p-3 text-sm">
                  <Link className="font-medium hover:underline" href={`/auftraege/${w.id}`}>
                    {w.number} · {w.plate || "–"}
                  </Link>
                  <div className="text-[var(--muted)]">{w.title}</div>
                  <form action={setExtraWorkApprovalAction} className="mt-2 flex flex-wrap gap-2">
                    <input type="hidden" name="work_order_id" value={w.id} />
                    <input type="hidden" name="extra_work_status" value="freigegeben" />
                    <button className="btn-primary px-2 py-1 text-xs" type="submit">
                      Zusatz freigeben
                    </button>
                  </form>
                  <form action={updateWorkOrderStatusAction} className="mt-1">
                    <input type="hidden" name="work_order_id" value={w.id} />
                    <input type="hidden" name="status" value="in_arbeit" />
                    <button className="btn-secondary px-2 py-1 text-xs" type="submit">
                      Auftrag freigeben → In Arbeit
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Abholbereit · SMS" tone="ok">
          {abholbereit.length === 0 ? (
            <Empty>Nichts abholbereit.</Empty>
          ) : (
            <ul className="space-y-3">
              {abholbereit.map((w) => (
                <li key={w.id} className="rounded-lg border border-[var(--line)] p-3 text-sm">
                  <Link className="font-medium hover:underline" href={`/auftraege/${w.id}`}>
                    {w.number} · {w.plate || "–"}
                  </Link>
                  <div className="text-[var(--muted)]">
                    Abholung {w.planned_pickup_at ? formatTime(w.planned_pickup_at) : "offen"}
                  </div>
                  <form action={quickPickupSmsAction} className="mt-2">
                    <input type="hidden" name="work_order_id" value={w.id} />
                    <button className="btn-secondary px-2 py-1 text-xs" type="submit">
                      Abhol-SMS (Test)
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Offerten nachfassen" tone="warn">
          {offeneOfferten.length === 0 ? (
            <Empty>Keine offenen Offerten.</Empty>
          ) : (
            <ul className="space-y-3">
              {offeneOfferten.map((o) => (
                <li key={o.id} className="rounded-lg border border-[var(--line)] p-3 text-sm">
                  <Link className="font-medium hover:underline" href={`/offerten/${o.id}`}>
                    {o.number} · {o.title}
                  </Link>
                  <div className="text-[var(--muted)]">{formatChf(o.total)}</div>
                  <div className="mt-1 flex gap-2 text-xs">
                    <Link href={`/kunden/${o.customer_id}`} className="text-[var(--accent)]">
                      Kunde
                    </Link>
                    <Link href={`/fahrzeuge`} className="text-[var(--accent)]">
                      Fahrzeug
                    </Link>
                  </div>
                  <form action={followUpOfferAction} className="mt-2">
                    <input type="hidden" name="offer_id" value={o.id} />
                    <button className="btn-secondary px-2 py-1 text-xs" type="submit">
                      Offerte nachfassen
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Rechnung vorbereiten" tone="danger">
          {ohneRechnung.length === 0 ? (
            <Empty>Alles verrechnet.</Empty>
          ) : (
            <ul className="space-y-3">
              {ohneRechnung.map((w) => (
                <li key={w.id} className="rounded-lg border border-[var(--line)] p-3 text-sm">
                  <Link className="font-medium hover:underline" href={`/auftraege/${w.id}`}>
                    {w.number} · {w.plate || "–"}
                  </Link>
                  <div className="text-[var(--muted)]">{w.title}</div>
                  <form action={createInvoiceFromWorkOrderAction} className="mt-2">
                    <input type="hidden" name="work_order_id" value={w.id} />
                    <button className="btn-primary px-2 py-1 text-xs" type="submit">
                      Rechnung vorbereiten
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {neueAnmeldungen.length > 0 ? (
        <Panel title="Neue Anmeldungen (QR)">
          <ul className="space-y-2 text-sm">
            {neueAnmeldungen.map((c) => (
              <li key={c.id}>
                <Link className="font-medium text-[var(--accent)]" href={`/anmeldungen`}>
                  {[c.first_name, c.last_name].filter(Boolean).join(" ") || "Ohne Name"}
                </Link>
                <span className="text-[var(--muted)]">
                  {" "}
                  · {c.plate || "–"} · {c.visit_reason || "–"}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {rueckmeldungen.length > 0 ? (
        <div className="mt-4">
          <Panel title="Fällige Rückmeldungen" tone="warn">
            <ul className="space-y-2 text-sm">
              {rueckmeldungen.map((w) => (
                <li key={w.id}>
                  <Link className="font-medium hover:underline" href={`/auftraege/${w.id}`}>
                    {w.number} · {w.plate || "–"}
                  </Link>
                  <span className="text-[var(--muted)]"> · fällig {w.follow_up_due}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      ) : null}

      <p className="mt-6 text-xs text-[var(--muted)]">
        Währung CHF · Zeitzone {TZ}
      </p>
    </div>
  );
}
