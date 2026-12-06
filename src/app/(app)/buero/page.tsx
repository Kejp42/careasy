import Link from "next/link";
import { AreaTabs, BUERO_TABS } from "@/components/AreaTabs";
import { Empty, PageHeader, StatusBadge } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { customerDisplayName, formatChf, formatDate } from "@/lib/format";

export default async function BueroPage() {
  const session = await requireSession();
  const gid = session.garageId;

  const [offers, invoices, toBill] = await Promise.all([
    sql<{
      id: string;
      number: string;
      status: string;
      total: string;
      company_name: string | null;
      first_name: string | null;
      last_name: string | null;
      customer_type: string | null;
    }>(
      `select o.id, o.number, o.status, o.total::text,
              c.company_name, c.first_name, c.last_name, c.customer_type
       from offers o
       left join customers c on c.id = o.customer_id
       where o.garage_id = $1
       order by o.created_at desc
       limit 5`,
      [gid],
    ).catch(() => []),
    sql<{
      id: string;
      number: string;
      status: string;
      total: string;
      issued_at: string | null;
      company_name: string | null;
      first_name: string | null;
      last_name: string | null;
      customer_type: string | null;
    }>(
      `select i.id, i.number, i.status, i.total::text, i.issued_at::text,
              c.company_name, c.first_name, c.last_name, c.customer_type
       from invoices i
       left join customers c on c.id = i.customer_id
       where i.garage_id = $1
       order by i.created_at desc
       limit 5`,
      [gid],
    ).catch(() => []),
    sql<{
      id: string;
      number: string;
      title: string;
      plate: string | null;
      company_name: string | null;
      first_name: string | null;
      last_name: string | null;
      customer_type: string | null;
    }>(
      `select w.id, w.number, w.title, v.plate,
              c.company_name, c.first_name, c.last_name, c.customer_type
       from work_orders w
       left join vehicles v on v.id = w.vehicle_id
       left join customers c on c.id = w.customer_id
       where w.garage_id = $1
         and w.status = 'abgeholt'
         and w.invoice_status in ('keine','offen')
         and coalesce(w.is_internal,false) = false
       order by w.created_at desc`,
      [gid],
    ),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Büro"
        subtitle="Offerten, Rechnungen und was noch abgerechnet werden muss"
      />
      <AreaTabs items={BUERO_TABS} activeHref="/buero" />

      <section>
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
          Noch abzurechnen
        </h3>
        {toBill.length === 0 ? (
          <Empty>Keine offenen Abrechnungen.</Empty>
        ) : (
          <ul className="border-t border-[var(--line)]">
            {toBill.map((w) => (
              <li key={w.id} className="list-row">
                <div>
                  <p className="font-medium">
                    {w.number} · {w.title}
                  </p>
                  <p className="text-sm text-[var(--muted)]">
                    {customerDisplayName({
                      customer_type: w.customer_type || undefined,
                      company_name: w.company_name,
                      first_name: w.first_name,
                      last_name: w.last_name,
                    })}
                    {w.plate ? ` · ${w.plate}` : ""}
                  </p>
                </div>
                <Link href={`/auftraege/${w.id}`} className="btn-primary">
                  Rechnung vorbereiten
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Letzte Offerten
          </h3>
          <Link href="/offerten" className="btn-link text-xs">
            Alle
          </Link>
        </div>
        {offers.length === 0 ? (
          <Empty>Keine Offerten.</Empty>
        ) : (
          <ul className="border-t border-[var(--line)]">
            {offers.map((o) => (
              <li key={o.id} className="list-row">
                <div>
                  <Link
                    href={`/offerten/${o.id}`}
                    className="font-medium hover:underline"
                  >
                    {o.number}
                  </Link>
                  <p className="text-sm text-[var(--muted)]">
                    {customerDisplayName({
                      customer_type: o.customer_type || undefined,
                      company_name: o.company_name,
                      first_name: o.first_name,
                      last_name: o.last_name,
                    })}
                  </p>
                </div>
                <div className="text-right">
                  <StatusBadge>{o.status}</StatusBadge>
                  <p className="mt-1 text-sm">{formatChf(o.total)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Letzte Rechnungen
          </h3>
          <Link href="/rechnungen" className="btn-link text-xs">
            Alle
          </Link>
        </div>
        {invoices.length === 0 ? (
          <Empty>Keine Rechnungen.</Empty>
        ) : (
          <ul className="border-t border-[var(--line)]">
            {invoices.map((i) => (
              <li key={i.id} className="list-row">
                <div>
                  <Link
                    href={`/rechnungen/${i.id}`}
                    className="font-medium hover:underline"
                  >
                    {i.number}
                  </Link>
                  <p className="text-sm text-[var(--muted)]">
                    {customerDisplayName({
                      customer_type: i.customer_type || undefined,
                      company_name: i.company_name,
                      first_name: i.first_name,
                      last_name: i.last_name,
                    })}
                    {i.issued_at ? ` · ${formatDate(i.issued_at)}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <StatusBadge>{i.status}</StatusBadge>
                  <p className="mt-1 text-sm">{formatChf(i.total)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
