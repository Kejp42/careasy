import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, StatusBadge } from "@/components/ui";
import {
  acceptSalesOfferAction,
  rejectSalesOfferAction,
} from "@/lib/actions/inventory";
import { requireSession } from "@/lib/auth";
import { sqlOne } from "@/lib/db";
import { formatChf, formatDate } from "@/lib/format";
import { TAX_REGIME_LABELS } from "@/lib/inventory";

export default async function VerkaufsoffertePage({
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
    sale_price: string;
    vat_rate: string;
    vat_total: string;
    total: string;
    tax_regime: string;
    notes: string | null;
    offer_date: string;
    valid_until: string | null;
    inventory_vehicle_id: string;
    prospect_id: string | null;
    invoice_id: string | null;
  }>(`select * from sales_offers where id = $1 and garage_id = $2`, [
    id,
    session.garageId,
  ]);
  if (!offer) notFound();

  const vehicle = await sqlOne<{
    make: string;
    model: string;
    plate: string | null;
    year: number | null;
  }>(
    `select make, model, plate, year from inventory_vehicles
     where id = $1 and garage_id = $2`,
    [offer.inventory_vehicle_id, session.garageId],
  );

  const prospect = offer.prospect_id
    ? await sqlOne<{
        first_name: string | null;
        last_name: string | null;
        email: string | null;
        phone: string | null;
      }>(
        `select first_name, last_name, email, phone from inventory_prospects
         where id = $1 and garage_id = $2`,
        [offer.prospect_id, session.garageId],
      )
    : null;

  return (
    <div>
      <PageHeader
        title={`Verkaufsofferte ${offer.number}`}
        subtitle={offer.title}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              className="btn-secondary"
              href={`/bestand/${offer.inventory_vehicle_id}`}
            >
              Zum Fahrzeug
            </Link>
            {offer.invoice_id ? (
              <Link className="btn-secondary" href={`/rechnungen/${offer.invoice_id}`}>
                Rechnungsentwurf
              </Link>
            ) : null}
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <StatusBadge
          tone={
            offer.status === "angenommen"
              ? "ok"
              : offer.status === "abgelehnt"
                ? "danger"
                : "warn"
          }
        >
          {offer.status}
        </StatusBadge>
        <StatusBadge>
          {TAX_REGIME_LABELS[offer.tax_regime] ?? offer.tax_regime}
        </StatusBadge>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel space-y-2 text-sm">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Fahrzeug
          </h3>
          <div className="font-medium">
            {vehicle?.make} {vehicle?.model}
            {vehicle?.year ? ` (${vehicle.year})` : ""}
          </div>
          <div>{vehicle?.plate || "ohne Kennzeichen"}</div>
          {prospect ? (
            <>
              <h3 className="pt-3 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
                Interessent
              </h3>
              <div className="font-medium">
                {[prospect.first_name, prospect.last_name].filter(Boolean).join(" ")}
              </div>
              <div className="text-[var(--muted)]">
                {[prospect.email, prospect.phone].filter(Boolean).join(" · ")}
              </div>
            </>
          ) : null}
          <h3 className="pt-3 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Beträge
          </h3>
          <div>Verkaufspreis {formatChf(offer.sale_price)}</div>
          <div>
            MWST {offer.vat_rate}% · {formatChf(offer.vat_total)}
          </div>
          <div className="text-lg font-semibold">Total {formatChf(offer.total)}</div>
          <div className="text-[var(--muted)]">
            Datum {formatDate(offer.offer_date)}
            {offer.valid_until ? ` · gültig bis ${formatDate(offer.valid_until)}` : ""}
          </div>
          {offer.notes ? <p className="pt-2">{offer.notes}</p> : null}
        </section>

        <section className="panel space-y-3 text-sm">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Aktionen
          </h3>
          {offer.status === "offen" ? (
            <>
              <p className="text-[var(--muted)]">
                Bei Annahme wird ein Rechnungsentwurf erstellt. Verkaufs-Steuerregeln
                müssen vor der Ausstellung geprüft werden.
              </p>
              <form action={acceptSalesOfferAction}>
                <input type="hidden" name="sales_offer_id" value={offer.id} />
                <button className="btn-primary" type="submit">
                  Annehmen → Rechnungsentwurf
                </button>
              </form>
              <form action={rejectSalesOfferAction}>
                <input type="hidden" name="sales_offer_id" value={offer.id} />
                <button className="btn-secondary" type="submit">
                  Ablehnen
                </button>
              </form>
            </>
          ) : offer.status === "angenommen" ? (
            <p>
              Angenommen.
              {offer.invoice_id ? (
                <>
                  {" "}
                  <Link className="text-[var(--accent)]" href={`/rechnungen/${offer.invoice_id}`}>
                    Rechnungsentwurf öffnen
                  </Link>
                </>
              ) : null}
            </p>
          ) : (
            <p>Abgelehnt.</p>
          )}
        </section>
      </div>
    </div>
  );
}
