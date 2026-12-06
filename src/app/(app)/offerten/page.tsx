import Link from "next/link";
import { AreaTabs, BUERO_TABS } from "@/components/AreaTabs";
import { PageHeader, PrimaryLink, StatusBadge } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { customerDisplayName, formatChf, formatDate } from "@/lib/format";

export default async function OffertenPage() {
  const session = await requireSession();
  const offers = await sql<{
    id: string;
    number: string;
    title: string;
    status: string;
    total: string;
    created_at: string;
    plate: string;
    customer_type: string;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
  }>(
    `select o.id, o.number, o.title, o.status, o.total, o.created_at,
            v.plate, c.customer_type, c.company_name, c.first_name, c.last_name
     from offers o
     join vehicles v on v.id = o.vehicle_id
     join customers c on c.id = o.customer_id
     where o.garage_id = $1
     order by o.created_at desc`,
    [session.garageId],
  );

  return (
    <div>
      <PageHeader
        title="Offerten"
        subtitle="Leistung wählen, Preisvorschlag prüfen, PDF und Status offen/angenommen/abgelehnt"
        actions={
          <div className="flex flex-wrap gap-2">
            <PrimaryLink href="/offerten/neu">Neue Offerte</PrimaryLink>
            <Link className="btn-secondary" href="/offerten/vorlagen">
              Vorlagen
            </Link>
          </div>
        }
      />
      <AreaTabs items={BUERO_TABS} activeHref="/offerten" />
      <div className="overflow-x-auto border-t border-[var(--line)]">
        <table className="table">
          <thead>
            <tr>
              <th>Nummer</th>
              <th>Titel</th>
              <th>Kunde / Fahrzeug</th>
              <th>Total</th>
              <th>Status</th>
              <th>Datum</th>
            </tr>
          </thead>
          <tbody>
            {offers.map((o) => (
              <tr key={o.id}>
                <td>
                  <Link className="font-medium hover:underline" href={`/offerten/${o.id}`}>
                    {o.number}
                  </Link>
                </td>
                <td>{o.title}</td>
                <td>
                  {customerDisplayName(o)} · {o.plate}
                </td>
                <td>{formatChf(o.total)}</td>
                <td>
                  <StatusBadge
                    tone={
                      o.status === "angenommen"
                        ? "ok"
                        : o.status === "abgelehnt"
                          ? "danger"
                          : o.status === "offen"
                            ? "info"
                            : "neutral"
                    }
                  >
                    {o.status}
                  </StatusBadge>
                </td>
                <td>{formatDate(o.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
