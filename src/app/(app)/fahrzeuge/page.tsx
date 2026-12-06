import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { customerDisplayName } from "@/lib/format";
import { AreaTabs, KUNDEN_TABS } from "@/components/AreaTabs";

export default async function FahrzeugePage() {
  const session = await requireSession();
  const vehicles = await sql<{
    id: string;
    plate: string;
    make: string;
    model: string;
    year: number | null;
    customer_id: string;
    customer_type: string;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
  }>(
    `select v.id, v.plate, v.make, v.model, v.year, v.customer_id,
            c.customer_type, c.company_name, c.first_name, c.last_name
     from vehicles v
     join customers c on c.id = v.customer_id
     where v.garage_id = $1
     order by v.plate`,
    [session.garageId],
  );

  return (
    <div>
      <PageHeader
        title="Kundenfahrzeuge"
        subtitle="Fahrzeuge aus Kundenakten"
        actions={
          <Link className="btn-primary" href="/kunden">
            Über Kunde anlegen
          </Link>
        }
      />
      <AreaTabs items={KUNDEN_TABS} activeHref="/fahrzeuge" />
      <div className="panel overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Kennzeichen</th>
              <th>Fahrzeug</th>
              <th>Kunde</th>
            </tr>
          </thead>
          <tbody>
            {vehicles.map((v) => (
              <tr key={v.id}>
                <td className="font-medium">{v.plate}</td>
                <td>
                  {v.make} {v.model}
                  {v.year ? ` (${v.year})` : ""}
                </td>
                <td>
                  <Link className="hover:underline" href={`/kunden/${v.customer_id}`}>
                    {customerDisplayName(v)}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
