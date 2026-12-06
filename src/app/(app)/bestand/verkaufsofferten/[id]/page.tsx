import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyTextButton } from "@/components/CopyTextButton";
import { PageHeader, StatusBadge } from "@/components/ui";
import {
  acceptSalesOfferAction,
  rejectSalesOfferAction,
} from "@/lib/actions/inventory";
import { requireSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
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
        company_name: string | null;
      }>(
        `select first_name, last_name, email, phone, company_name
         from inventory_prospects where id = $1 and garage_id = $2`,
        [offer.prospect_id, session.garageId],
      )
    : null;

  const dossier = await sqlOne<{
    id: string;
    public_summary: string | null;
    status: string;
  }>(
    `select id, public_summary, status from sales_dossiers
     where inventory_vehicle_id = $1 and garage_id = $2 limit 1`,
    [offer.inventory_vehicle_id, session.garageId],
  ).catch(() => null);

  const works = await sql<{ description: string }>(
    `select w.description from accident_works w
     join accident_cases c on c.id = w.accident_case_id
     where c.inventory_vehicle_id = $1 and w.garage_id = $2
     order by w.work_date nulls last limit 8`,
    [offer.inventory_vehicle_id, session.garageId],
  ).catch(() => []);

  const buyerName =
    [prospect?.first_name, prospect?.last_name].filter(Boolean).join(" ") ||
    prospect?.company_name ||
    "Interessent";

  const overviewText = [
    `Verkaufsübersicht ${offer.number}`,
    `${vehicle?.make || ""} ${vehicle?.model || ""}${vehicle?.year ? ` (${vehicle.year})` : ""}`,
    vehicle?.plate ? `Kennzeichen ${vehicle.plate}` : null,
    `Käufer ${buyerName}`,
    prospect?.email || null,
    `Verkaufspreis ${formatChf(offer.sale_price)}`,
    `MWST ${offer.vat_rate}% · ${formatChf(offer.vat_total)}`,
    `Total ${formatChf(offer.total)}`,
    dossier?.public_summary || null,
    works.length
      ? `Freigegebene Arbeiten: ${works.map((w) => w.description).join("; ")}`
      : null,
    "Interne Kosten und Marge sind nicht enthalten.",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Verkaufsübersicht ${offer.number}`}
        subtitle={`${vehicle?.make || ""} ${vehicle?.model || ""}${
          vehicle?.plate ? ` · ${vehicle.plate}` : ""
        }`}
        actions={
          <Link
            className="btn-secondary"
            href={`/bestand/${offer.inventory_vehicle_id}`}
          >
            Zur Akte
          </Link>
        }
      />

      <div className="flex flex-wrap gap-2">
        <StatusBadge>{offer.status}</StatusBadge>
        <StatusBadge>
          {TAX_REGIME_LABELS[offer.tax_regime] ?? offer.tax_regime}
        </StatusBadge>
        <span className="text-sm text-[var(--muted)]">
          Für den Käufer · ohne interne Kosten
        </span>
      </div>

      <section className="border border-[var(--line)] p-4 space-y-3 text-sm">
        <h3 className="text-base font-semibold">Bestätigen</h3>
        <div>
          <p className="text-xs uppercase tracking-wide text-[var(--muted)]">
            Fahrzeug
          </p>
          <p className="font-medium">
            {vehicle?.make} {vehicle?.model}
            {vehicle?.year ? ` (${vehicle.year})` : ""}
          </p>
          <p>{vehicle?.plate || "ohne Kennzeichen"}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-[var(--muted)]">
            Käufer
          </p>
          <p className="font-medium">{buyerName}</p>
          <p className="text-[var(--muted)]">
            {[prospect?.email, prospect?.phone].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-[var(--muted)]">
            Preis
          </p>
          <p>Verkaufspreis {formatChf(offer.sale_price)}</p>
          <p>
            MWST {offer.vat_rate}% · {formatChf(offer.vat_total)}
          </p>
          <p className="text-lg font-semibold">Total {formatChf(offer.total)}</p>
        </div>
        {dossier?.public_summary ? (
          <div>
            <p className="text-xs uppercase tracking-wide text-[var(--muted)]">
              Freigegebene Unterlagen
            </p>
            <p className="whitespace-pre-wrap">{dossier.public_summary}</p>
            <Link className="btn-link" href={`/dossier/${dossier.id}`}>
              Dossier
            </Link>
          </div>
        ) : null}
        {works.length > 0 ? (
          <div>
            <p className="text-xs uppercase tracking-wide text-[var(--muted)]">
              Arbeiten / Schäden (öffentlich)
            </p>
            <ul className="list-disc pl-5 text-[var(--muted)]">
              {works.map((w, i) => (
                <li key={i}>{w.description}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <p className="text-xs text-[var(--muted)]">
          Datum {formatDate(offer.offer_date)}
          {offer.valid_until ? ` · gültig bis ${formatDate(offer.valid_until)}` : ""}
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          <CopyTextButton text={overviewText} label="Übersicht kopieren" />
          <a
            className="btn-secondary"
            href={`/api/pdf/verkaufsofferte/${offer.id}`}
            target="_blank"
            rel="noreferrer"
          >
            PDF öffnen
          </a>
        </div>
      </section>

      <section className="border border-[var(--line)] p-4 space-y-3">
        <h3 className="text-base font-semibold">Abschluss</h3>
        {offer.status === "offen" ? (
          <>
            <p className="text-sm text-[var(--muted)]">
              Eigene Aktion: Annahme erzeugt einen Rechnungsentwurf. Steuerprüfung
              vor Ausstellung.
            </p>
            <form action={acceptSalesOfferAction}>
              <input type="hidden" name="sales_offer_id" value={offer.id} />
              <button className="btn-primary" type="submit">
                Verkauf abschliessen → Rechnungsentwurf
              </button>
            </form>
            <form action={rejectSalesOfferAction}>
              <input type="hidden" name="sales_offer_id" value={offer.id} />
              <button className="btn-ghost" type="submit">
                Ablehnen
              </button>
            </form>
          </>
        ) : offer.status === "angenommen" ? (
          <div className="space-y-2">
            <p className="text-sm">Angenommen.</p>
            {offer.invoice_id ? (
              <Link className="btn-primary" href={`/rechnungen/${offer.invoice_id}`}>
                Rechnungsentwurf öffnen
              </Link>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-[var(--muted)]">Abgelehnt.</p>
        )}
      </section>
    </div>
  );
}
