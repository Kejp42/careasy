import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, StatusBadge } from "@/components/ui";
import { setExtraWorkApprovalAction } from "@/lib/actions/offers";
import {
  createInvoiceFromWorkOrderAction,
  sendPickupSmsTestAction,
  updateWorkOrderStatusAction,
} from "@/lib/actions/work-orders";
import { requireSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
import { customerDisplayName, formatChf, formatDateTime } from "@/lib/format";
import { previewPickupSms } from "@/lib/sms";
import {
  WORK_ORDER_STATUS_LABELS,
  type WorkOrderStatus,
} from "@/lib/types";

const STATUSES: WorkOrderStatus[] = [
  "geplant",
  "fahrzeug_da",
  "in_arbeit",
  "wartet_freigabe",
  "abholbereit",
  "abgeholt",
];

export default async function AuftragDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sms?: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const sp = await searchParams;
  const wo = await sqlOne<{
    id: string;
    number: string;
    title: string;
    status: WorkOrderStatus;
    invoice_status: string;
    needs_approval: boolean;
    planned_pickup_at: string | null;
    ready_at: string | null;
    notes: string | null;
    customer_id: string | null;
    vehicle_id: string | null;
    offer_id: string | null;
    extra_work_status: string;
    extra_work_note: string | null;
    extra_work_amount: string | null;
    is_internal: boolean;
    inventory_vehicle_id: string | null;
    allocated_cost: string | null;
  }>(`select * from work_orders where id = $1 and garage_id = $2`, [
    id,
    session.garageId,
  ]);
  if (!wo) notFound();

  const customer = wo.customer_id
    ? await sqlOne(
        `select * from customers where id = $1 and garage_id = $2`,
        [wo.customer_id, session.garageId],
      )
    : null;
  const vehicle = wo.vehicle_id
    ? await sqlOne<{ plate: string; make: string; model: string }>(
        `select plate, make, model from vehicles where id = $1 and garage_id = $2`,
        [wo.vehicle_id, session.garageId],
      )
    : null;
  const inventoryVehicle = wo.inventory_vehicle_id
    ? await sqlOne<{ make: string; model: string; plate: string | null }>(
        `select make, model, plate from inventory_vehicles
         where id = $1 and garage_id = $2`,
        [wo.inventory_vehicle_id, session.garageId],
      )
    : null;
  const invoice = await sqlOne<{ id: string; number: string }>(
    `select id, number from invoices where work_order_id = $1 and garage_id = $2`,
    [id, session.garageId],
  );
  const smsLogs = await sql<{
    id: string;
    to_phone: string;
    body: string;
    status: string;
    created_at: string;
  }>(
    `select id, to_phone, body, status, created_at from sms_log
     where work_order_id = $1 and garage_id = $2
     order by created_at desc limit 5`,
    [id, session.garageId],
  );

  let smsPreview = null as Awaited<ReturnType<typeof previewPickupSms>> | null;
  if (
    !wo.is_internal &&
    wo.customer_id &&
    (wo.status === "abholbereit" || wo.status === "abgeholt")
  ) {
    smsPreview = await previewPickupSms(session.garageId, wo.id);
  }

  const needsInvoice =
    !wo.is_internal &&
    wo.status === "abgeholt" &&
    ["keine", "offen"].includes(wo.invoice_status) &&
    !invoice;
  const needsSms = wo.status === "abholbereit" && !!smsPreview;
  const needsApproval = wo.extra_work_status === "beantragt" || wo.status === "wartet_freigabe";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Auftrag ${wo.number}`}
        subtitle={
          wo.is_internal
            ? `${wo.title} · Intern · ${inventoryVehicle ? `${inventoryVehicle.make} ${inventoryVehicle.model}` : "Bestand"}`
            : `${wo.title} · ${vehicle?.plate ?? ""} · ${customerDisplayName(customer || {})}`
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {wo.inventory_vehicle_id ? (
              <Link className="btn-secondary" href={`/bestand/${wo.inventory_vehicle_id}`}>
                Zum Bestand
              </Link>
            ) : null}
            <Link className="btn-secondary" href="/werkstatt">
              Zur Arbeitsliste
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge>{WORK_ORDER_STATUS_LABELS[wo.status]}</StatusBadge>
        {wo.is_internal ? (
          <StatusBadge>Intern · Kosten {formatChf(wo.allocated_cost)}</StatusBadge>
        ) : (
          <StatusBadge>Rechnung: {wo.invoice_status}</StatusBadge>
        )}
        {wo.extra_work_status && wo.extra_work_status !== "keine" ? (
          <StatusBadge>Zusatz: {wo.extra_work_status}</StatusBadge>
        ) : null}
      </div>

      {/* Passende Hauptaktion oben */}
      {needsInvoice ? (
        <section className="border border-[var(--line)] p-4">
          <h3 className="mb-2 text-base font-semibold">Noch abzurechnen</h3>
          <p className="mb-3 text-sm text-[var(--muted)]">
            Auftrag erledigt – Rechnung vorbereiten.
          </p>
          <form action={createInvoiceFromWorkOrderAction}>
            <input type="hidden" name="work_order_id" value={wo.id} />
            <button className="btn-primary" type="submit">
              Rechnung vorbereiten
            </button>
          </form>
        </section>
      ) : null}

      {needsSms ? (
        <section className="border border-[var(--line)] p-4">
          <h3 className="mb-2 text-base font-semibold">SMS vorbereiten</h3>
          <p className="mb-2 text-sm text-[var(--muted)]">
            Empfänger: {smsPreview!.toPhone} · Testmodus
          </p>
          <div className="mb-3 whitespace-pre-wrap border border-[var(--line)] bg-[var(--soft)] p-3 text-sm">
            {smsPreview!.body}
          </div>
          <form action={sendPickupSmsTestAction}>
            <input type="hidden" name="work_order_id" value={wo.id} />
            <button className="btn-primary" type="submit">
              Test-SMS protokollieren
            </button>
          </form>
        </section>
      ) : null}

      {needsApproval ? (
        <section className="border border-[var(--line)] p-4">
          <h3 className="mb-2 text-base font-semibold">Freigabe öffnen</h3>
          <p className="text-sm text-[var(--muted)]">
            Zusatzarbeit oder Freigabe ausstehend – unten speichern.
          </p>
        </section>
      ) : null}

      {sp.sms === "ok" ? (
        <p className="flash">Abhol-SMS im Testmodus protokolliert (kein Live-Versand).</p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Status setzen
          </h3>
          <form action={updateWorkOrderStatusAction} className="flex flex-wrap gap-2">
            <input type="hidden" name="work_order_id" value={wo.id} />
            <select className="field max-w-xs" name="status" defaultValue={wo.status}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {WORK_ORDER_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
            <button
              className={needsInvoice || needsSms ? "btn-secondary" : "btn-primary"}
              type="submit"
            >
              Speichern
            </button>
          </form>
          {wo.offer_id ? (
            <p className="mt-3 text-sm">
              Aus Offerte:{" "}
              <Link className="hover:underline" href={`/offerten/${wo.offer_id}`}>
                öffnen
              </Link>
            </p>
          ) : null}
        </section>

        <section className="panel">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Abhol-SMS (Testmodus)
          </h3>
          {smsPreview ? (
            <div className="space-y-3 text-sm">
              <div>
                <div className="text-[var(--muted)]">Empfänger (Demo)</div>
                <div className="font-medium">{smsPreview.toPhone}</div>
              </div>
              <div className="whitespace-pre-wrap border border-[var(--line)] bg-[var(--soft)] p-3">
                {smsPreview.body}
              </div>
              <form action={sendPickupSmsTestAction}>
                <input type="hidden" name="work_order_id" value={wo.id} />
                <button className="btn-secondary" type="submit">
                  Test-SMS protokollieren
                </button>
              </form>
              <p className="text-xs text-[var(--muted)]">
                Anbieter konfigurierbar, aktuell nur Testmodus – kein Live-Versand.
              </p>
            </div>
          ) : (
            <p className="text-sm text-[var(--muted)]">
              Zuerst Status auf «Abholbereit» setzen, dann erscheint die SMS-Vorschau.
            </p>
          )}
          {smsLogs.length > 0 ? (
            <div className="mt-4 border-t border-[var(--line)] pt-3">
              <h4 className="text-xs font-semibold uppercase text-[var(--muted)]">
                Protokoll
              </h4>
              <ul className="mt-2 space-y-2 text-xs">
                {smsLogs.map((l) => (
                  <li key={l.id}>
                    {formatDateTime(l.created_at)} · {l.to_phone} · {l.status}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        <section className="panel">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Zusatzarbeiten-Freigabe
          </h3>
          <p className="mb-3 text-sm text-[var(--muted)]">
            Separat vom Werkstattstatus. Aktuell: {wo.extra_work_status}
            {wo.extra_work_amount != null
              ? ` · ${formatChf(wo.extra_work_amount)}`
              : ""}
          </p>
          {wo.extra_work_note ? (
            <p className="mb-3 border border-[var(--line)] bg-[var(--soft)] p-2 text-sm">
              {wo.extra_work_note}
            </p>
          ) : null}
          <form action={setExtraWorkApprovalAction} className="space-y-3">
            <input type="hidden" name="work_order_id" value={wo.id} />
            <label className="block text-sm">
              <span className="mb-1 block text-[var(--muted)]">Status</span>
              <select
                className="field"
                name="extra_work_status"
                defaultValue={wo.extra_work_status || "keine"}
              >
                <option value="keine">Keine</option>
                <option value="beantragt">Beantragt (Freigabe fehlt)</option>
                <option value="freigegeben">Freigegeben</option>
                <option value="abgelehnt">Abgelehnt</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-[var(--muted)]">Betrag CHF</span>
              <input
                className="field"
                name="extra_work_amount"
                type="number"
                step="0.05"
                defaultValue={wo.extra_work_amount ?? ""}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-[var(--muted)]">Notiz</span>
              <textarea
                className="field"
                name="extra_work_note"
                rows={2}
                defaultValue={wo.extra_work_note || ""}
              />
            </label>
            <button className="btn-secondary" type="submit">
              Freigabe speichern
            </button>
          </form>
        </section>

        <section className="panel">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            {wo.is_internal ? "Interne Kosten" : "Rechnung"}
          </h3>
          {wo.is_internal ? (
            <p className="text-sm text-[var(--muted)]">
              Keine Kundenrechnung. Zugerechnete Kosten:{" "}
              {formatChf(wo.allocated_cost)}
              {wo.inventory_vehicle_id ? (
                <>
                  {" "}
                  ·{" "}
                  <Link
                    className="btn-link"
                    href={`/bestand/${wo.inventory_vehicle_id}`}
                  >
                    Bestandsfahrzeug
                  </Link>
                </>
              ) : null}
            </p>
          ) : invoice ? (
            <Link className="btn-primary" href={`/rechnungen/${invoice.id}`}>
              Rechnung {invoice.number} öffnen
            </Link>
          ) : needsInvoice ? (
            <p className="text-sm text-[var(--muted)]">
              Hauptaktion oben: Rechnung vorbereiten.
            </p>
          ) : (
            <form action={createInvoiceFromWorkOrderAction}>
              <input type="hidden" name="work_order_id" value={wo.id} />
              <button className="btn-primary" type="submit">
                Rechnung als Entwurf erstellen
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}

