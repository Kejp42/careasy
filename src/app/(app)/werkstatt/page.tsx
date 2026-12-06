import Link from "next/link";
import { AreaTabs, WERKSTATT_TABS } from "@/components/AreaTabs";
import { Empty, PageHeader, StatusBadge } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { customerDisplayName } from "@/lib/format";
import { workOrderAction, type WorkListItem } from "@/lib/worklist";
import type { WorkOrderStatus } from "@/lib/types";

export default async function WerkstattPage() {
  const session = await requireSession();
  const gid = session.garageId;

  const orders = await sql<{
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
  );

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
    <div>
      <PageHeader
        title="Werkstatt"
        subtitle="Offene Arbeit und direkte Aktionen"
      />
      <AreaTabs items={WERKSTATT_TABS} activeHref="/werkstatt" />

      {items.length === 0 ? (
        <Empty>Keine offenen Werkstattarbeiten.</Empty>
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
    </div>
  );
}
