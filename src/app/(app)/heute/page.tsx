import Link from "next/link";
import { Empty, PageHeader, StatusBadge } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import {
  LEAD_STATUS_LABELS,
  leadDisplayName,
  akquiseActionLabel,
} from "@/lib/crm";
import { sql } from "@/lib/db";
import { customerDisplayName, TZ } from "@/lib/format";
import { workOrderAction, type WorkListItem } from "@/lib/worklist";
import type { WorkOrderStatus } from "@/lib/types";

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

  const [orders, akquiseDue] = await Promise.all([
    sql<{
      id: string;
      number: string;
      title: string;
      status: WorkOrderStatus;
      invoice_status: string;
      is_internal: boolean | null;
      plate: string | null;
      customer_type: string | null;
      company_name: string | null;
      first_name: string | null;
      last_name: string | null;
    }>(
      `select w.id, w.number, w.title, w.status, w.invoice_status, w.is_internal,
              coalesce(v.plate, iv.plate) as plate,
              c.customer_type, c.company_name, c.first_name, c.last_name
       from work_orders w
       left join vehicles v on v.id = w.vehicle_id
       left join inventory_vehicles iv on iv.id = w.inventory_vehicle_id
       left join customers c on c.id = w.customer_id
       where w.garage_id = $1
         and (
           w.status in ('geplant','fahrzeug_da','in_arbeit','wartet_freigabe','abholbereit')
           or (w.status = 'abgeholt' and w.invoice_status in ('keine','offen') and coalesce(w.is_internal,false) = false)
         )
       order by
         case
           when w.status = 'abgeholt' and w.invoice_status in ('keine','offen') then 0
           when w.status = 'abholbereit' then 1
           when w.status = 'wartet_freigabe' then 2
           when w.status = 'in_arbeit' then 3
           else 4
         end,
         w.created_at desc`,
      [gid],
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
         and follow_up_at is not null
         and follow_up_at <= current_date
         and conversation_status in ('antwort_offen','rueckfrage','gesendet','interesse')
       order by follow_up_at
       limit 5`,
      [gid],
    ).catch(() => []),
  ]);

  const items: WorkListItem[] = orders
    .map((o) =>
      workOrderAction({
        id: o.id,
        status: o.status,
        invoice_status: o.invoice_status,
        title: `${o.number} · ${o.title}`,
        plate: o.plate,
        customerName: customerDisplayName({
          customer_type: o.customer_type || undefined,
          company_name: o.company_name,
          first_name: o.first_name,
          last_name: o.last_name,
        }),
        is_internal: o.is_internal,
      }),
    )
    .filter((x): x is WorkListItem => x != null)
    .sort((a, b) => a.priority - b.priority);

  return (
    <div className="space-y-8">
      {params.ok ? <p className="flash">Erledigt: {params.ok}</p> : null}

      <PageHeader
        title="Heute"
        subtitle={`${dateLabel} · Was steht an, für wen, welche Aktion?`}
      />

      <section>
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Offene Arbeit
          </h3>
          <Link href="/werkstatt" className="btn-link text-xs">
            Werkstatt
          </Link>
        </div>
        {items.length === 0 ? (
          <Empty>Keine offenen Arbeiten.</Empty>
        ) : (
          <ul className="border-t border-[var(--line)]">
            {items.map((item) => (
              <li key={item.id} className="list-row">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{item.title}</p>
                  <p className="text-sm text-[var(--muted)]">{item.forWhom}</p>
                  <div className="mt-1">
                    <StatusBadge>{item.statusLabel}</StatusBadge>
                  </div>
                </div>
                <Link href={item.href} className="btn-primary shrink-0">
                  {item.actionLabel}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {akquiseDue.length > 0 ? (
        <section>
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
              Akquise fällig
            </h3>
            <Link href="/crm" className="btn-link text-xs">
              Alle Firmen
            </Link>
          </div>
          <ul className="border-t border-[var(--line)]">
            {akquiseDue.map((lead) => (
              <li key={lead.id} className="list-row">
                <div className="min-w-0">
                  <p className="font-medium">{leadDisplayName(lead)}</p>
                  <p className="text-sm text-[var(--muted)]">
                    {[lead.industry, lead.city].filter(Boolean).join(" · ") ||
                      LEAD_STATUS_LABELS[lead.conversation_status]}
                  </p>
                </div>
                <Link
                  href={`/crm/leads/${lead.id}`}
                  className="btn-secondary shrink-0"
                >
                  {akquiseActionLabel(lead.conversation_status)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="text-xs text-[var(--muted)]">
        CHF · {TZ} · SMS/Mail im Testmodus
      </p>
    </div>
  );
}
