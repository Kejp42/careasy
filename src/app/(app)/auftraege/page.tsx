import Link from "next/link";
import { AreaTabs, WERKSTATT_TABS } from "@/components/AreaTabs";
import { PageHeader, StatusBadge } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { customerDisplayName } from "@/lib/format";
import { WORK_ORDER_STATUS_LABELS, type WorkOrderStatus } from "@/lib/types";

export default async function AuftraegePage() {
  const session = await requireSession();
  const orders = await sql<{
    id: string;
    number: string;
    title: string;
    status: WorkOrderStatus;
    invoice_status: string;
    plate: string | null;
    customer_type: string | null;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
  }>(
    `select w.id, w.number, w.title, w.status, w.invoice_status,
            coalesce(v.plate, iv.plate) as plate,
            c.customer_type, c.company_name, c.first_name, c.last_name
     from work_orders w
     left join vehicles v on v.id = w.vehicle_id
     left join inventory_vehicles iv on iv.id = w.inventory_vehicle_id
     left join customers c on c.id = w.customer_id
     where w.garage_id = $1
     order by w.created_at desc`,
    [session.garageId],
  );

  return (
    <div>
      <PageHeader
        title="Aufträge"
        subtitle="Vollständige Werkstattliste"
      />
      <AreaTabs items={WERKSTATT_TABS} activeHref="/auftraege" />
      <div className="overflow-x-auto border-t border-[var(--line)]">
        <table className="table">
          <thead>
            <tr>
              <th>Nummer</th>
              <th>Titel</th>
              <th>Kunde / Fahrzeug</th>
              <th>Status</th>
              <th>Rechnung</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => {
              const needsBill =
                o.status === "abgeholt" &&
                ["keine", "offen"].includes(o.invoice_status);
              const action =
                o.status === "abholbereit"
                  ? "SMS vorbereiten"
                  : o.status === "wartet_freigabe"
                    ? "Freigabe öffnen"
                    : needsBill
                      ? "Rechnung vorbereiten"
                      : "Öffnen";
              return (
                <tr key={o.id}>
                  <td>
                    <Link
                      className="font-medium hover:underline"
                      href={`/auftraege/${o.id}`}
                    >
                      {o.number}
                    </Link>
                  </td>
                  <td>{o.title}</td>
                  <td>
                    {customerDisplayName({
                      customer_type: o.customer_type || undefined,
                      company_name: o.company_name,
                      first_name: o.first_name,
                      last_name: o.last_name,
                    })}
                    {o.plate ? ` · ${o.plate}` : ""}
                  </td>
                  <td>
                    <StatusBadge>
                      {WORK_ORDER_STATUS_LABELS[o.status]}
                    </StatusBadge>
                  </td>
                  <td>{o.invoice_status}</td>
                  <td>
                    <Link href={`/auftraege/${o.id}`} className="btn-ghost">
                      {action}
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
