import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, Field, StatusBadge } from "@/components/ui";
import {
  addCustomerContactAction,
  addCustomerNoteAction,
} from "@/lib/actions/crm";
import { createVehicleAction } from "@/lib/actions/customers";
import { requireSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
import { customerDisplayName, formatChf, formatDate, formatDateTime } from "@/lib/format";
import { WORK_ORDER_STATUS_LABELS, type WorkOrderStatus } from "@/lib/types";

export default async function KundeDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from_lead?: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const sp = await searchParams;
  const customer = await sqlOne<{
    id: string;
    garage_id: string;
    customer_type: string;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
    email: string | null;
    phone: string | null;
    street: string | null;
    zip: string | null;
    city: string | null;
    notes: string | null;
    industry: string | null;
    source: string | null;
    converted_from_lead_id: string | null;
  }>(`select * from customers where id = $1 and garage_id = $2`, [
    id,
    session.garageId,
  ]);
  if (!customer) notFound();

  const [
    vehicles,
    contacts,
    notes,
    appointments,
    workOrders,
    offers,
    invoices,
    sms,
    mails,
    interactions,
  ] = await Promise.all([
    sql<{
      id: string;
      plate: string;
      make: string;
      model: string;
      year: number | null;
    }>(
      `select id, plate, make, model, year from vehicles
       where customer_id = $1 and garage_id = $2 order by plate`,
      [id, session.garageId],
    ),
    sql<{
      id: string;
      first_name: string | null;
      last_name: string | null;
      role_title: string | null;
      email: string | null;
      phone: string | null;
      is_primary: boolean;
    }>(
      `select * from customer_contacts
       where customer_id = $1 and garage_id = $2
       order by is_primary desc, last_name`,
      [id, session.garageId],
    ),
    sql<{
      id: string;
      body: string;
      created_by: string | null;
      created_at: string;
    }>(
      `select id, body, created_by, created_at from customer_notes
       where customer_id = $1 and garage_id = $2 order by created_at desc`,
      [id, session.garageId],
    ),
    sql<{
      id: string;
      kind: string;
      title: string;
      starts_at: string;
    }>(
      `select id, kind, title, starts_at from appointments
       where customer_id = $1 and garage_id = $2 order by starts_at desc limit 20`,
      [id, session.garageId],
    ),
    sql<{
      id: string;
      number: string;
      title: string;
      status: WorkOrderStatus;
    }>(
      `select id, number, title, status from work_orders
       where customer_id = $1 and garage_id = $2 order by created_at desc`,
      [id, session.garageId],
    ),
    sql<{
      id: string;
      number: string;
      title: string;
      status: string;
      total: string;
    }>(
      `select id, number, title, status, total from offers
       where customer_id = $1 and garage_id = $2 order by created_at desc`,
      [id, session.garageId],
    ),
    sql<{
      id: string;
      number: string;
      status: string;
      total: string;
    }>(
      `select id, number, status, total from invoices
       where customer_id = $1 and garage_id = $2 order by created_at desc`,
      [id, session.garageId],
    ),
    sql<{
      id: string;
      to_phone: string;
      body: string;
      created_at: string;
      status: string;
    }>(
      `select s.id, s.to_phone, s.body, s.created_at, s.status
       from sms_log s
       join work_orders w on w.id = s.work_order_id
       where w.customer_id = $1 and s.garage_id = $2
       order by s.created_at desc`,
      [id, session.garageId],
    ),
    sql<{
      id: string;
      direction: string;
      subject: string;
      created_at: string;
    }>(
      `select m.id, m.direction, m.subject, m.created_at
       from crm_mail_log m
       join crm_leads l on l.id = m.lead_id
       where l.customer_id = $1 and m.garage_id = $2
       order by m.created_at desc`,
      [id, session.garageId],
    ),
    sql<{
      id: string;
      channel: string;
      direction: string;
      subject: string | null;
      body: string | null;
      created_at: string;
    }>(
      `select id, channel, direction, subject, body, created_at
       from crm_interactions
       where customer_id = $1 and garage_id = $2
       order by created_at desc`,
      [id, session.garageId],
    ),
  ]);

  return (
    <div>
      <PageHeader
        title={customerDisplayName(customer)}
        subtitle={[
          customer.customer_type,
          customer.industry,
          customer.street,
          `${customer.zip ?? ""} ${customer.city ?? ""}`.trim(),
          customer.phone,
          customer.email,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <Link className="btn-secondary" href="/kunden">
            Zurück
          </Link>
        }
      />

      {sp.from_lead ? (
        <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Aus Lead übernommen. CRM-Verlauf bleibt verknüpft
          {customer.converted_from_lead_id ? (
            <>
              {" "}
              (
              <Link
                className="underline"
                href={`/crm/leads/${customer.converted_from_lead_id}`}
              >
                Lead öffnen
              </Link>
              ).
            </>
          ) : (
            "."
          )}
        </p>
      ) : null}

      <div className="mb-6 grid gap-4 md:grid-cols-2">
        <section className="panel">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Ansprechpartner
          </h3>
          {contacts.length === 0 ? (
            <p className="mb-3 text-sm text-[var(--muted)]">Noch keine Ansprechpartner.</p>
          ) : (
            <ul className="mb-3 space-y-2 text-sm">
              {contacts.map((c) => (
                <li key={c.id}>
                  <span className="font-medium">
                    {[c.first_name, c.last_name].filter(Boolean).join(" ")}
                  </span>
                  {c.is_primary ? (
                    <StatusBadge tone="ok">primär</StatusBadge>
                  ) : null}
                  <div className="text-[var(--muted)]">
                    {[c.role_title, c.email, c.phone].filter(Boolean).join(" · ")}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <form action={addCustomerContactAction} className="grid gap-2 sm:grid-cols-2">
            <input type="hidden" name="customer_id" value={customer.id} />
            <Field label="Vorname" name="first_name" />
            <Field label="Nachname" name="last_name" />
            <Field label="Funktion" name="role_title" />
            <Field label="E-Mail" name="email" type="email" />
            <Field label="Telefon" name="phone" />
            <label className="flex items-end gap-2 pb-2 text-sm">
              <input type="checkbox" name="is_primary" /> Primär
            </label>
            <div className="sm:col-span-2">
              <button className="btn-secondary" type="submit">
                Ansprechpartner speichern
              </button>
            </div>
          </form>
        </section>

        <section className="panel">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Fahrzeuge
          </h3>
          {vehicles.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">Noch keine Fahrzeuge.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {vehicles.map((v) => (
                <li key={v.id}>
                  <span className="font-medium">{v.plate}</span> · {v.make} {v.model}
                  {v.year ? ` (${v.year})` : ""}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4">
            <Link
              className="btn-primary"
              href={`/offerten/neu?customer_id=${customer.id}${vehicles[0] ? `&vehicle_id=${vehicles[0].id}` : ""}`}
            >
              Serviceofferte erstellen
            </Link>
          </div>
        </section>
      </div>

      <section className="panel mb-6">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
          Historie
        </h3>
        <div className="grid gap-4 lg:grid-cols-2">
          <HistoryBlock title="Termine">
            {appointments.map((a) => (
              <li key={a.id}>
                {formatDateTime(a.starts_at)} · {a.kind} · {a.title}
              </li>
            ))}
          </HistoryBlock>
          <HistoryBlock title="Aufträge">
            {workOrders.map((w) => (
              <li key={w.id}>
                <Link className="hover:underline" href={`/auftraege/${w.id}`}>
                  {w.number}
                </Link>{" "}
                · {w.title} · {WORK_ORDER_STATUS_LABELS[w.status]}
              </li>
            ))}
          </HistoryBlock>
          <HistoryBlock title="Offerten">
            {offers.map((o) => (
              <li key={o.id}>
                <Link className="hover:underline" href={`/offerten/${o.id}`}>
                  {o.number}
                </Link>{" "}
                · {o.title} · {formatChf(o.total)} · {o.status}
              </li>
            ))}
          </HistoryBlock>
          <HistoryBlock title="Rechnungen">
            {invoices.map((i) => (
              <li key={i.id}>
                <Link className="hover:underline" href={`/rechnungen/${i.id}`}>
                  {i.number}
                </Link>{" "}
                · {formatChf(i.total)} · {i.status}
              </li>
            ))}
          </HistoryBlock>
          <HistoryBlock title="Mails">
            {mails.map((m) => (
              <li key={m.id}>
                {formatDateTime(m.created_at)} · {m.direction} · {m.subject}
              </li>
            ))}
            {interactions
              .filter((i) => i.channel === "mail")
              .map((i) => (
                <li key={i.id}>
                  {formatDateTime(i.created_at)} · CRM · {i.subject || i.body}
                </li>
              ))}
          </HistoryBlock>
          <HistoryBlock title="SMS">
            {sms.map((s) => (
              <li key={s.id}>
                {formatDateTime(s.created_at)} · {s.to_phone} · {s.status}
              </li>
            ))}
          </HistoryBlock>
        </div>
      </section>

      <section className="panel mb-6 max-w-3xl">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
          Notizen
        </h3>
        {customer.notes ? (
          <p className="mb-3 text-sm text-[var(--muted)]">Stamm: {customer.notes}</p>
        ) : null}
        <ul className="mb-3 space-y-2 text-sm">
          {notes.map((n) => (
            <li key={n.id} className="rounded-lg bg-slate-50 p-2">
              <div className="text-[var(--muted)]">
                {formatDate(n.created_at)}
                {n.created_by ? ` · ${n.created_by}` : ""}
              </div>
              <div>{n.body}</div>
            </li>
          ))}
        </ul>
        <form action={addCustomerNoteAction} className="space-y-2">
          <input type="hidden" name="customer_id" value={customer.id} />
          <textarea className="field" name="body" rows={3} required placeholder="Neue Notiz" />
          <button className="btn-secondary" type="submit">
            Notiz speichern
          </button>
        </form>
      </section>

      <section className="panel max-w-2xl">
        <h3 className="mb-4 font-display text-xl font-semibold">Fahrzeug anlegen</h3>
        <form action={createVehicleAction} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="customer_id" value={customer.id} />
          <Field label="Kennzeichen" name="plate" required placeholder="AG 123456" />
          <Field label="Marke" name="make" required />
          <Field label="Modell" name="model" required />
          <Field label="Jahr" name="year" type="number" />
          <Field label="VIN" name="vin" />
          <Field label="Farbe" name="color" />
          <Field label="Kilometerstand" name="mileage_km" type="number" />
          <label className="block text-sm sm:col-span-2">
            <span className="mb-1 block text-[var(--muted)]">Notizen</span>
            <textarea className="field" name="notes" rows={2} />
          </label>
          <div className="sm:col-span-2">
            <button className="btn-primary" type="submit">
              Fahrzeug speichern
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function HistoryBlock({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const items = Array.isArray(children) ? children : [children];
  const filtered = items.filter(Boolean);
  return (
    <div>
      <h4 className="mb-1 text-xs font-semibold uppercase text-[var(--muted)]">
        {title}
      </h4>
      {filtered.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">–</p>
      ) : (
        <ul className="space-y-1 text-sm">{children}</ul>
      )}
    </div>
  );
}
