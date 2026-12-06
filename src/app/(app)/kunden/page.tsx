import Link from "next/link";
import { AreaTabs, KUNDEN_TABS } from "@/components/AreaTabs";
import { PageHeader, Field, PrimaryLink } from "@/components/ui";
import { createCustomerAction } from "@/lib/actions/customers";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { customerDisplayName } from "@/lib/format";

export default async function KundenPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const session = await requireSession();
  const { q } = await searchParams;
  const query = (q || "").trim();
  const customers = await sql<{
    id: string;
    customer_type: string;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
    email: string | null;
    phone: string | null;
    city: string | null;
  }>(
    query
      ? `select id, customer_type, company_name, first_name, last_name, email, phone, city
         from customers where garage_id = $1
           and (
             coalesce(company_name,'') ilike $2
             or coalesce(first_name,'') ilike $2
             or coalesce(last_name,'') ilike $2
             or coalesce(email,'') ilike $2
             or coalesce(phone,'') ilike $2
           )
         order by coalesce(company_name, last_name, first_name)`
      : `select id, customer_type, company_name, first_name, last_name, email, phone, city
         from customers where garage_id = $1
         order by coalesce(company_name, last_name, first_name)`,
    query ? [session.garageId, `%${query}%`] : [session.garageId],
  );

  return (
    <div>
      <PageHeader
        title="Kunden"
        subtitle="Privat- und Firmenkunden der Garage"
        actions={<PrimaryLink href="#neu">Neuer Kunde</PrimaryLink>}
      />
      <AreaTabs items={KUNDEN_TABS} activeHref="/kunden" />
      <div className="mb-6 overflow-x-auto border-t border-[var(--line)]">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Typ</th>
              <th>Kontakt</th>
              <th>Ort</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id}>
                <td>
                  <Link className="font-medium hover:underline" href={`/kunden/${c.id}`}>
                    {customerDisplayName(c)}
                  </Link>
                </td>
                <td>{c.customer_type}</td>
                <td>
                  <div>{c.phone || "–"}</div>
                  <div className="text-[var(--muted)]">{c.email || ""}</div>
                </td>
                <td>{c.city || "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section id="neu" className="panel max-w-2xl">
        <h3 className="mb-4 font-display text-xl font-semibold">Kunde anlegen</h3>
        <form action={createCustomerAction} className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm sm:col-span-2">
            <span className="mb-1 block text-[var(--muted)]">Typ</span>
            <select className="field" name="customer_type" defaultValue="privat">
              <option value="privat">Privat</option>
              <option value="firma">Firma</option>
            </select>
          </label>
          <Field label="Firma" name="company_name" />
          <Field label="Vorname" name="first_name" />
          <Field label="Nachname" name="last_name" />
          <Field label="E-Mail" name="email" type="email" />
          <Field label="Telefon" name="phone" placeholder="+41 …" />
          <Field label="Strasse" name="street" />
          <Field label="PLZ" name="zip" />
          <Field label="Ort" name="city" />
          <label className="block text-sm sm:col-span-2">
            <span className="mb-1 block text-[var(--muted)]">Notizen</span>
            <textarea className="field" name="notes" rows={3} />
          </label>
          <div className="sm:col-span-2">
            <button className="btn-primary" type="submit">
              Speichern
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
