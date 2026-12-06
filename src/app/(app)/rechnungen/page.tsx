import Link from "next/link";
import { AreaTabs, BUERO_TABS } from "@/components/AreaTabs";
import { PageHeader, StatusBadge } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { customerDisplayName, formatChf, formatDate } from "@/lib/format";

export default async function RechnungenPage() {
  const session = await requireSession();
  const invoices = await sql<{
    id: string;
    number: string;
    status: string;
    total: string;
    issue_date: string;
    customer_type: string;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
  }>(
    `select i.id, i.number, i.status, i.total, i.issue_date::text,
            c.customer_type, c.company_name, c.first_name, c.last_name
     from invoices i
     join customers c on c.id = i.customer_id
     where i.garage_id = $1
     order by i.created_at desc`,
    [session.garageId],
  );

  return (
    <div>
      <PageHeader
        title="Rechnungen"
        subtitle="Fortlaufende Nummern und Schweizer QR-Zahlteil"
      />
      <AreaTabs items={BUERO_TABS} activeHref="/rechnungen" />
      <div className="overflow-x-auto border-t border-[var(--line)]">
        <table className="table">
          <thead>
            <tr>
              <th>Nummer</th>
              <th>Kunde</th>
              <th>Total</th>
              <th>Status</th>
              <th>Datum</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((i) => (
              <tr key={i.id}>
                <td>
                  <Link className="font-medium hover:underline" href={`/rechnungen/${i.id}`}>
                    {i.number}
                  </Link>
                </td>
                <td>{customerDisplayName(i)}</td>
                <td>{formatChf(i.total)}</td>
                <td>
                  <StatusBadge tone={i.status === "gestellt" ? "ok" : "neutral"}>
                    {i.status}
                  </StatusBadge>
                </td>
                <td>{formatDate(i.issue_date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {invoices.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--muted)]">
            Noch keine Rechnungen. Aus einem Auftrag einen Entwurf erstellen.
          </p>
        ) : null}
      </div>
    </div>
  );
}
