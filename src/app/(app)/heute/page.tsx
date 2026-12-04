import Link from "next/link";
import { Empty, StatusBadge } from "@/components/ui";
import {
  acceptVehicleAction,
  checkInCustomerAction,
  quickPickupSmsAction,
} from "@/lib/actions/heute";
import { requireSession } from "@/lib/auth";
import {
  LEAD_STATUS_LABELS,
  leadDisplayName,
  akquiseActionLabel,
} from "@/lib/crm";
import { sql } from "@/lib/db";
import {
  customerDisplayName,
  formatTime,
  TZ,
} from "@/lib/format";
import { WORK_ORDER_STATUS_LABELS, type WorkOrderStatus } from "@/lib/types";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

export default async function HeutePage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string }>;
}) {
  const session = await requireSession();
  const params = await searchParams;
  const gid = session.garageId;

  const dateLabel = new Intl.DateTimeFormat("de-CH", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: TZ,
  }).format(new Date());

  const [
    termine,
    abholbereit,
    ankaufOpen,
    openInvoices,
    akquiseDue,
    draftMails,
    freeSlot,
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
      work_status: WorkOrderStatus | null;
      customer_type: string | null;
      first_name: string | null;
      last_name: string | null;
      company_name: string | null;
    }>(
      `select a.id, a.kind, a.title, a.starts_at, a.ends_at,
              coalesce(v.plate, iv.plate) as plate,
              a.customer_id, a.vehicle_id, a.work_order_id,
              w.status as work_status,
              c.customer_type, c.first_name, c.last_name, c.company_name
       from appointments a
       left join vehicles v on v.id = a.vehicle_id
       left join inventory_vehicles iv on iv.id = a.inventory_vehicle_id
       left join customers c on c.id = a.customer_id
       left join work_orders w on w.id = a.work_order_id
       where a.garage_id = $1
         and (a.starts_at at time zone $2)::date = (now() at time zone $2)::date
       order by a.starts_at`,
      [gid, TZ],
    ),
    sql<{ id: string }>(
      `select id from work_orders
       where garage_id = $1 and status = 'abholbereit'`,
      [gid],
    ),
    sql<{ c: number }>(
      `select count(*)::int as c from purchase_candidates
       where garage_id = $1
         and status = 'aktiv'
         and decision in ('offen','pruefen','nachverhandeln')`,
      [gid],
    ).catch(() => [{ c: 0 }]),
    sql<{ c: number }>(
      `select count(*)::int as c from invoices
       where garage_id = $1 and status in ('offen','entwurf','gestellt')`,
      [gid],
    ).catch(async () =>
      sql<{ c: number }>(
        `select count(*)::int as c from work_orders
         where garage_id = $1 and status = 'abgeholt'
           and invoice_status in ('keine','offen')
           and coalesce(is_internal,false) = false`,
        [gid],
      ),
    ),
    sql<{
      id: string;
      company_name: string | null;
      first_name: string | null;
      last_name: string | null;
      lead_type: string;
      industry: string | null;
      city: string | null;
      conversation_status: string;
      follow_up_at: string | null;
    }>(
      `select id, company_name, first_name, last_name, lead_type, industry, city,
              conversation_status, follow_up_at::text
       from crm_leads
       where garage_id = $1
         and conversation_status not in ('zusage','geschlossen','absage')
       order by
         case when follow_up_at is not null and follow_up_at <= current_date then 0 else 1 end,
         case conversation_status
           when 'neu' then 0
           when 'entwurf' then 1
           when 'antwort_offen' then 2
           when 'interesse' then 3
           else 4
         end,
         updated_at desc nulls last
       limit 8`,
      [gid],
    ).catch(() => []),
    sql<{ c: number }>(
      `select count(*)::int as c from crm_mail_drafts
       where garage_id = $1 and status in ('entwurf','geprueft')`,
      [gid],
    ).catch(() => [{ c: 0 }]),
    sql<{ starts_at: string; ends_at: string }>(
      `select starts_at, ends_at from appointments
       where garage_id = $1
         and (starts_at at time zone $2)::date = (now() at time zone $2)::date
       order by starts_at desc limit 1`,
      [gid, TZ],
    ).catch(() => []),
  ]);

  const dueCount = akquiseDue.filter(
    (l) =>
      l.follow_up_at &&
      ["antwort_offen", "rueckfrage", "gesendet", "interesse"].includes(
        l.conversation_status,
      ),
  ).length;

  const kindLabel: Record<string, string> = {
    annahme: "Fahrzeugannahme",
    arbeit: "Werkstattarbeit",
    abholung: "Abholung",
    probefahrt: "Probefahrt",
    aufbereitung: "Aufbereitung",
  };

  const statusForAppt = (t: (typeof termine)[number]) => {
    if (t.work_status === "abholbereit") return "Abholbereit";
    if (t.work_status === "in_arbeit" || t.work_status === "fahrzeug_da")
      return WORK_ORDER_STATUS_LABELS[t.work_status];
    if (t.kind === "annahme") return "Geplant";
    if (t.kind === "abholung") return "Bestätigt";
    return "Geplant";
  };

  return (
    <div className="space-y-6">
      {params.ok ? <p className="flash">Erledigt: {params.ok}</p> : null}

      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--soft)]">
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-full opacity-30 sm:w-1/2 sm:opacity-50"
          style={{
            backgroundImage: "url(/demo/werkstatt-hero.jpg)",
            backgroundSize: "cover",
            backgroundPosition: "center right",
            filter: "grayscale(1)",
            maskImage:
              "linear-gradient(90deg, transparent 0%, black 35%, black 100%)",
            WebkitMaskImage:
              "linear-gradient(90deg, transparent 0%, black 35%, black 100%)",
          }}
        />
        <div className="relative max-w-xl px-5 py-6 sm:px-7 sm:py-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">
            {dateLabel}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-4xl">
            Heute in der Garage
          </h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {termine.length} Termine · {abholbereit.length} Fahrzeuge abholbereit
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/ausweis" className="btn-primary">
              Fahrzeug erfassen
            </Link>
            <Link href="/offerten/neu" className="btn-secondary">
              Offerte erstellen
            </Link>
          </div>
        </div>
      </section>

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/ankauf" className="kpi-card">
          <div className="flex items-start justify-between">
            <span className="text-sm text-[var(--muted)]">Ankauf & Bestand</span>
            <span aria-hidden>↗</span>
          </div>
          <p className="mt-3 text-3xl font-semibold tabular-nums">
            {Number(ankaufOpen[0]?.c || 0)}
          </p>
          <p className="mt-1 text-sm text-[var(--muted)]">Ankäufe in Prüfung</p>
        </Link>
        <Link href="/kalender" className="kpi-card">
          <div className="flex items-start justify-between">
            <span className="text-sm text-[var(--muted)]">Werkstatt</span>
            <span aria-hidden>↗</span>
          </div>
          <p className="mt-3 text-3xl font-semibold tabular-nums">
            {termine.length}
          </p>
          <p className="mt-1 text-sm text-[var(--muted)]">Termine heute</p>
        </Link>
        <Link href="/crm" className="kpi-card">
          <div className="flex items-start justify-between">
            <span className="text-sm text-[var(--muted)]">Akquise</span>
            <span aria-hidden>↗</span>
          </div>
          <p className="mt-3 text-3xl font-semibold tabular-nums">{dueCount}</p>
          <p className="mt-1 text-sm text-[var(--muted)]">Wiedervorlagen fällig</p>
        </Link>
        <Link href="/rechnungen" className="kpi-card">
          <div className="flex items-start justify-between">
            <span className="text-sm text-[var(--muted)]">Buchhaltung</span>
            <span aria-hidden>↗</span>
          </div>
          <p className="mt-3 text-3xl font-semibold tabular-nums">
            {Number(openInvoices[0]?.c || 0)}
          </p>
          <p className="mt-1 text-sm text-[var(--muted)]">Offene Rechnungen</p>
        </Link>
      </div>

      {/* Columns */}
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <section className="panel min-w-0 overflow-hidden">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold">Werkstatt</h2>
              <p className="text-sm text-[var(--muted)]">
                Die nächsten Termine und Abholungen.
              </p>
            </div>
            <Link href="/kalender" className="btn-link shrink-0">
              Kalender öffnen ↗
            </Link>
          </div>
          {termine.length === 0 ? (
            <Empty>Keine Termine für heute.</Empty>
          ) : (
            <ul className="divide-y divide-[var(--line)]">
              {termine.map((t) => (
                <li
                  key={t.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 flex-1 gap-3">
                    <span className="w-12 shrink-0 text-sm font-semibold tabular-nums">
                      {formatTime(t.starts_at)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {t.title ||
                          `${kindLabel[t.kind] || t.kind}${t.plate ? ` · ${t.plate}` : ""}`}
                      </p>
                      <p className="text-sm text-[var(--muted)]">
                        {kindLabel[t.kind] || t.kind}
                        {t.plate ? ` · ${t.plate}` : ""}
                        {" · "}
                        {customerDisplayName({
                          customer_type: t.customer_type || undefined,
                          company_name: t.company_name,
                          first_name: t.first_name,
                          last_name: t.last_name,
                        })}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {t.work_order_id ? (
                          <form action={acceptVehicleAction}>
                            <input type="hidden" name="work_order_id" value={t.work_order_id} />
                            <button className="btn-ghost text-xs" type="submit">
                              Annehmen
                            </button>
                          </form>
                        ) : (
                          <form action={checkInCustomerAction}>
                            <input type="hidden" name="appointment_id" value={t.id} />
                            <button className="btn-ghost text-xs" type="submit">
                              Anmelden
                            </button>
                          </form>
                        )}
                        {t.work_status === "abholbereit" && t.work_order_id ? (
                          <form action={quickPickupSmsAction}>
                            <input type="hidden" name="work_order_id" value={t.work_order_id} />
                            <button className="btn-ghost text-xs" type="submit">
                              Abhol-SMS
                            </button>
                          </form>
                        ) : null}
                        {t.work_order_id ? (
                          <Link className="btn-link text-xs" href={`/auftraege/${t.work_order_id}`}>
                            Auftrag
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <StatusBadge>{statusForAppt(t)}</StatusBadge>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 border-t border-[var(--line)] pt-3 text-xs text-[var(--muted)]">
            {freeSlot[0]
              ? `Letzter gebuchter Slot endet · ${formatTime(freeSlot[0].ends_at)}`
              : "Kalender heute noch frei – Termin unter Kalender anlegen."}
          </p>
        </section>

        <section className="panel min-w-0 overflow-hidden">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold">Akquise</h2>
              <p className="text-sm text-[var(--muted)]">
                Firmen und nächste Kontaktaufnahme.
              </p>
            </div>
            <Link href="/crm" className="btn-link shrink-0">
              Alle Firmen ↗
            </Link>
          </div>
          {akquiseDue.length === 0 ? (
            <Empty>
              Keine offenen Firmenkontakte. Excel-Import unter Akquise starten.
            </Empty>
          ) : (
            <ul className="divide-y divide-[var(--line)]">
              {akquiseDue.slice(0, 6).map((lead) => {
                const name = leadDisplayName(lead);
                return (
                  <li
                    key={lead.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--soft)] text-xs font-semibold">
                        {initials(name) || "–"}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{name}</p>
                        <p className="truncate text-sm text-[var(--muted)]">
                          {[lead.industry, lead.city].filter(Boolean).join(" · ") ||
                            LEAD_STATUS_LABELS[lead.conversation_status] ||
                            lead.conversation_status}
                        </p>
                      </div>
                    </div>
                    <Link href={`/crm/leads/${lead.id}`} className="btn-ghost shrink-0">
                      {akquiseActionLabel(lead.conversation_status)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3 text-sm">
            <p className="text-[var(--muted)]">
              {Number(draftMails[0]?.c || 0)} Mailentwürfe zur Prüfung
            </p>
            <Link href="/crm" className="btn-link">
              Entwürfe öffnen ↗
            </Link>
          </div>
        </section>
      </div>

      <p className="text-xs text-[var(--muted)]">
        Währung CHF · Zeitzone {TZ} · SMS/Mail im Testmodus
      </p>
    </div>
  );
}
