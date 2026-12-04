import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, StatusBadge } from "@/components/ui";
import { PriceSuggestionPanel } from "@/components/PriceSuggestionPanel";
import {
  acceptOfferAction,
  updateOfferStatusAction,
} from "@/lib/actions/offers";
import { requireSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
import { customerDisplayName, formatChf, formatDate } from "@/lib/format";
import type { PriceSuggestion } from "@/lib/pricing";

export default async function OfferteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const offer = await sqlOne<{
    id: string;
    number: string;
    title: string;
    status: string;
    valid_until: string | null;
    notes: string | null;
    subtotal: string;
    vat_total: string;
    total: string;
    net_price: string | null;
    discount_amount: string | null;
    parts_cost: string | null;
    labor_minutes: number | null;
    vehicle_features: string | null;
    service_label: string | null;
    template_code: string | null;
    offer_date: string | null;
    billed_amount: string | null;
    suggested_min: string | null;
    suggested_max: string | null;
    suggestion_mode: string | null;
    suggestion_rationale: string | null;
    final_price_set_by: string | null;
    created_at: string;
    customer_id: string;
    vehicle_id: string;
  }>(`select * from offers where id = $1 and garage_id = $2`, [
    id,
    session.garageId,
  ]);
  if (!offer) notFound();

  const customer = await sqlOne(
    `select * from customers where id = $1 and garage_id = $2`,
    [offer.customer_id, session.garageId],
  );
  const vehicle = await sqlOne<{ plate: string; make: string; model: string }>(
    `select plate, make, model from vehicles where id = $1 and garage_id = $2`,
    [offer.vehicle_id, session.garageId],
  );
  const items = await sql<{
    description: string;
    quantity: string;
    unit: string;
    unit_price: string;
    vat_rate: string;
    line_total: string;
  }>(
    `select * from offer_items where offer_id = $1 and garage_id = $2 order by position`,
    [id, session.garageId],
  );
  const workOrder = await sqlOne<{ id: string; number: string }>(
    `select id, number from work_orders where offer_id = $1 and garage_id = $2`,
    [id, session.garageId],
  );
  const ai = await sqlOne<{ enabled: boolean }>(
    `select enabled from ai_settings where garage_id = $1`,
    [session.garageId],
  );

  const frozenSuggestion: PriceSuggestion | null = offer.suggestion_rationale
    ? {
        mode: (offer.suggestion_mode as PriceSuggestion["mode"]) || "manual",
        min: offer.suggested_min != null ? Number(offer.suggested_min) : null,
        max: offer.suggested_max != null ? Number(offer.suggested_max) : null,
        suggested:
          offer.suggested_min != null
            ? Number(offer.suggested_min)
            : offer.suggested_max != null
              ? Number(offer.suggested_max)
              : null,
        thinData: offer.suggestion_mode !== "comparable",
        rationale: offer.suggestion_rationale,
        cases: [],
        template: null,
        kiConnected: Boolean(ai?.enabled),
        kiNote: ai?.enabled
          ? "Garage-KI verbunden."
          : "KI nicht verbunden – damaliger Vorschlag war deterministisch.",
      }
    : null;

  return (
    <div>
      <PageHeader
        title={`Offerte ${offer.number}`}
        subtitle={offer.service_label || offer.title}
        actions={
          <div className="flex flex-wrap gap-2">
            <a className="btn-secondary" href={`/api/pdf/offerte/${offer.id}`}>
              PDF herunterladen
            </a>
            {workOrder ? (
              <Link className="btn-primary" href={`/auftraege/${workOrder.id}`}>
                Auftrag {workOrder.number}
              </Link>
            ) : offer.status !== "abgelehnt" ? (
              <form action={acceptOfferAction}>
                <input type="hidden" name="offer_id" value={offer.id} />
                <button className="btn-primary" type="submit">
                  Annehmen → Werkstattauftrag
                </button>
              </form>
            ) : null}
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <StatusBadge
          tone={
            offer.status === "angenommen"
              ? "ok"
              : offer.status === "abgelehnt"
                ? "danger"
                : "info"
          }
        >
          {offer.status}
        </StatusBadge>
        {offer.template_code ? (
          <StatusBadge>{offer.template_code}</StatusBadge>
        ) : null}
        <span className="text-sm text-[var(--muted)]">
          {customerDisplayName(customer || {})} · {vehicle?.plate} · Datum{" "}
          {formatDate(offer.offer_date || offer.created_at)}
          {offer.final_price_set_by ? ` · Preis von ${offer.final_price_set_by}` : ""}
        </span>
      </div>

      {offer.status === "offen" ? (
        <form action={updateOfferStatusAction} className="mb-4 flex flex-wrap gap-2">
          <input type="hidden" name="offer_id" value={offer.id} />
          <button className="btn-secondary" name="status" value="abgelehnt" type="submit">
            Ablehnen
          </button>
        </form>
      ) : null}

      {frozenSuggestion ? (
        <div className="mb-4">
          <PriceSuggestionPanel suggestion={frozenSuggestion} />
          <p className="mt-2 text-xs text-[var(--muted)]">
            Eingefrorener Vorschlag zum Erstellungszeitpunkt – ändert sich nicht mehr.
          </p>
        </div>
      ) : null}

      <div className="mb-4 grid gap-4 md:grid-cols-2">
        <section className="panel text-sm space-y-1">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Erfasste Daten
          </h3>
          <div>Leistung: {offer.service_label || "–"}</div>
          <div>Fahrzeugmerkmale: {offer.vehicle_features || "–"}</div>
          <div>Arbeitszeit: {offer.labor_minutes != null ? `${offer.labor_minutes} Min.` : "–"}</div>
          <div>Teile: {formatChf(offer.parts_cost)}</div>
          <div>Rabatt: {formatChf(offer.discount_amount)}</div>
          <div>Nettopreis: {formatChf(offer.net_price ?? offer.subtotal)}</div>
          <div>
            Verrechneter Betrag:{" "}
            {offer.billed_amount != null ? formatChf(offer.billed_amount) : "noch offen"}
          </div>
          {offer.notes ? <div>Notizen: {offer.notes}</div> : null}
        </section>
        <section className="panel text-sm">
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Kunde / Fahrzeug
          </h3>
          <div>{customerDisplayName(customer || {})}</div>
          <div>
            {vehicle?.plate} · {vehicle?.make} {vehicle?.model}
          </div>
          {offer.valid_until ? (
            <div className="mt-2 text-[var(--muted)]">
              Gültig bis {formatDate(offer.valid_until)}
            </div>
          ) : null}
        </section>
      </div>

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
          <div>Zwischentotal {formatChf(offer.subtotal)}</div>
          {Number(offer.discount_amount) > 0 ? (
            <div>Rabatt −{formatChf(offer.discount_amount)}</div>
          ) : null}
          <div>MWST {formatChf(offer.vat_total)}</div>
          <div className="text-base font-semibold">Total {formatChf(offer.total)}</div>
        </div>
      </div>
    </div>
  );
}
