import Link from "next/link";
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
    plate: string;
    customer_type: string;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
  }>(
    `select w.id, w.number, w.title, w.status, w.invoice_status, v.plate,
            c.customer_type, c.company_name, c.first_name, c.last_name
     from work_orders w
     join vehicles v on v.id = w.vehicle_id
     join customers c on c.id = w.customer_id
     where w.garage_id = $1
     order by w.created_at desc`,
    [session.garageId],
  );

  return (
    <div>
      <PageHeader
        title="Werkstattaufträge"
        subtitle="Status von Geplant bis Abgeholt"
      />
      <div className="panel overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Nummer</th>
              <th>Titel</th>
              <th>Kunde / Fahrzeug</th>
              <th>Status</th>
              <th>Rechnung</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td>
                  <Link className="font-medium hover:underline" href={`/auftraege/${o.id}`}>
                    {o.number}
                  </Link>
                </td>
                <td>{o.title}</td>
                <td>
                  {customerDisplayName(o)} · {o.plate}
                </td>
                <td>
                  <StatusBadge
                    tone={
                      o.status === "abholbereit"
                        ? "ok"
                        : o.status === "wartet_freigabe"
                          ? "warn"
                          : "neutral"
                    }
                  >
                    {WORK_ORDER_STATUS_LABELS[o.status]}
                  </StatusBadge>
                </td>
                <td>{o.invoice_status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
