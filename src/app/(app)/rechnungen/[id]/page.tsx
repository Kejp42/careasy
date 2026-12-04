import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, StatusBadge } from "@/components/ui";
import { confirmSalesTaxCheckAction } from "@/lib/actions/inventory";
import { finalizeInvoiceAction } from "@/lib/actions/work-orders";
import { requireSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
import { customerDisplayName, formatChf, formatDate } from "@/lib/format";
import { TAX_REGIME_LABELS, salesTaxChecklist } from "@/lib/inventory";
import { formatQrReference } from "@/lib/qr-reference";

export default async function RechnungDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ verkauf?: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const sp = await searchParams;
  const invoice = await sqlOne<{
    id: string;
    number: string;
    status: string;
    issue_date: string;
    due_date: string | null;
    subtotal: string;
    vat_total: string;
    total: string;
    qr_reference: string | null;
    work_order_id: string | null;
    customer_id: string;
    sales_offer_id: string | null;
    inventory_vehicle_id: string | null;
    tax_regime: string | null;
    tax_check_done: boolean;
    tax_check_notes: string | null;
    tax_checked_by: string | null;
    notes: string | null;
  }>(`select * from invoices where id = $1 and garage_id = $2`, [
    id,
    session.garageId,
  ]);
  if (!invoice) notFound();

  const customer = await sqlOne(
    `select * from customers where id = $1 and garage_id = $2`,
    [invoice.customer_id, session.garageId],
  );
  const items = await sql<{
    description: string;
    quantity: string;
    unit: string;
    unit_price: string;
    line_total: string;
  }>(
    `select * from invoice_items where invoice_id = $1 and garage_id = $2 order by position`,
    [id, session.garageId],
  );
  const garage = await sqlOne<{ iban: string; legal_name: string }>(
    `select iban, legal_name from garages where id = $1`,
    [session.garageId],
  );

  const isSales = !!invoice.sales_offer_id;
  const regime = invoice.tax_regime || "normal";
  const checklist = isSales ? salesTaxChecklist(regime) : [];
  const canFinalize =
    invoice.status === "entwurf" && (!isSales || invoice.tax_check_done);

  const inventory = invoice.inventory_vehicle_id
    ? await sqlOne<{ make: string; model: string; plate: string | null }>(
        `select make, model, plate from inventory_vehicles
         where id = $1 and garage_id = $2`,
        [invoice.inventory_vehicle_id, session.garageId],
      )
    : null;

  return (
    <div>
      <PageHeader
        title={`Rechnung ${invoice.number}`}
        subtitle={`${customerDisplayName(customer || {})} · ${formatDate(invoice.issue_date)}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <a className="btn-secondary" href={`/api/pdf/rechnung/${invoice.id}`}>
              PDF mit QR-Zahlteil
            </a>
            {canFinalize ? (
              <form action={finalizeInvoiceAction}>
                <input type="hidden" name="invoice_id" value={invoice.id} />
                <button className="btn-primary" type="submit">
                  Als gestellt markieren
                </button>
              </form>
            ) : null}
            {invoice.work_order_id ? (
              <Link className="btn-secondary" href={`/auftraege/${invoice.work_order_id}`}>
                Zum Auftrag
              </Link>
            ) : null}
            {invoice.sales_offer_id ? (
              <Link
                className="btn-secondary"
                href={`/bestand/verkaufsofferten/${invoice.sales_offer_id}`}
              >
                Zur Verkaufsofferte
              </Link>
            ) : null}
            {invoice.inventory_vehicle_id ? (
              <Link
                className="btn-secondary"
                href={`/bestand/${invoice.inventory_vehicle_id}`}
              >
                Zum Bestandsfahrzeug
              </Link>
            ) : null}
          </div>
        }
      />

      {sp.verkauf === "1" ? (
        <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Rechnungsentwurf aus Verkaufsofferte. Bitte Verkaufs-Steuerregeln prüfen,
          bevor die Rechnung gestellt wird.
        </p>
      ) : null}

      <div className="mb-4 flex flex-wrap gap-2">
        <StatusBadge tone={invoice.status === "gestellt" ? "ok" : "neutral"}>
          {invoice.status}
        </StatusBadge>
        {isSales ? (
          <StatusBadge tone={invoice.tax_check_done ? "ok" : "warn"}>
            {invoice.tax_check_done ? "Steuerprüfung erledigt" : "Steuerprüfung offen"}
          </StatusBadge>
        ) : null}
        {invoice.qr_reference ? (
          <span className="text-sm text-[var(--muted)]">
            QR-Ref. {formatQrReference(invoice.qr_reference)}
          </span>
        ) : null}
      </div>

      {isSales ? (
        <section className="panel mb-4 space-y-3 border-amber-300/70">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Verkaufs-Steuerregeln
          </h3>
          {inventory ? (
            <p className="text-sm">
              Fahrzeug: {inventory.make} {inventory.model}
              {inventory.plate ? ` · ${inventory.plate}` : ""}
            </p>
          ) : null}
          <p className="text-sm">
            Regime: {TAX_REGIME_LABELS[regime] ?? regime}
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {checklist.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          {invoice.tax_check_done ? (
            <p className="text-sm text-emerald-800">
              Geprüft von {invoice.tax_checked_by || "–"}
              {invoice.tax_check_notes ? ` · ${invoice.tax_check_notes}` : ""}
            </p>
          ) : (
            <form action={confirmSalesTaxCheckAction} className="grid gap-2 md:grid-cols-2">
              <input type="hidden" name="invoice_id" value={invoice.id} />
              <label className="text-sm md:col-span-2">
                Steuerregime bestätigen
                <select className="input mt-1" name="tax_regime" defaultValue={regime}>
                  {Object.entries(TAX_REGIME_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm md:col-span-2">
                Prüfnotiz
                <input
                  className="input mt-1"
                  name="tax_check_notes"
                  placeholder="z. B. Differenzbesteuerung dokumentiert"
                />
              </label>
              <button className="btn-primary md:col-span-2" type="submit">
                Steuerprüfung bestätigen
              </button>
            </form>
          )}
          {!invoice.tax_check_done && invoice.status === "entwurf" ? (
            <p className="text-sm text-amber-900">
              Stellen erst nach bestätigter Steuerprüfung möglich.
            </p>
          ) : null}
        </section>
      ) : null}

      <div className="panel overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Position</th>
              <th>Menge</th>
              <th>Preis</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, i) => (
              <tr key={i}>
                <td>{item.description}</td>
                <td>
                  {item.quantity} {item.unit}
                </td>
                <td>{formatChf(item.unit_price)}</td>
                <td>{formatChf(item.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 space-y-1 text-right text-sm">
          <div>Zwischentotal {formatChf(invoice.subtotal)}</div>
          <div>MWST {formatChf(invoice.vat_total)}</div>
          <div className="text-base font-semibold">Total {formatChf(invoice.total)}</div>
        </div>
        <div className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-[var(--muted)]">
          Zahlbar an {garage?.legal_name} · IBAN {garage?.iban}
          {invoice.due_date ? ` · fällig ${formatDate(invoice.due_date)}` : ""}
        </div>
      </div>
    </div>
  );
}
