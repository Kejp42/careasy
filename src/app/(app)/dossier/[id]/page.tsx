import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, StatusBadge } from "@/components/ui";
import {
  approveSalesDossierAction,
  attachDossierToSalesOfferAction,
  upsertSalesDossierAction,
} from "@/lib/actions/accident";
import { summarizeWorks } from "@/lib/accident";
import { requireSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
import { formatChf, formatDate } from "@/lib/format";

export default async function VerkaufsdossierPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const sp = await searchParams;

  const d = await sqlOne<{
    id: string;
    inventory_vehicle_id: string;
    accident_case_id: string | null;
    public_summary: string | null;
    internal_notes: string | null;
    purchase_price: string | null;
    total_costs: string | null;
    asking_price: string | null;
    expected_margin: string | null;
    achieved_margin: string | null;
    cost_coverage: string | null;
    purchase_calc_max_mid: string | null;
    status: string;
    approved_version: string | null;
    approved_at: string | null;
    sales_offer_id: string | null;
  }>(`select * from sales_dossiers where id=$1 and garage_id=$2`, [
    id,
    session.garageId,
  ]);
  if (!d) notFound();

  const vehicle = await sqlOne<{
    make: string;
    model: string;
    plate: string | null;
    photos: string[] | null;
  }>(
    `select make, model, plate, photos from inventory_vehicles where id=$1 and garage_id=$2`,
    [d.inventory_vehicle_id, session.garageId],
  );

  const parts = d.accident_case_id
    ? await sql<{
        part_name: string;
        position_note: string | null;
        condition_note: string | null;
        open_question: string | null;
      }>(
        `select part_name, position_note, condition_note, open_question
         from accident_parts where accident_case_id=$1 and garage_id=$2`,
        [d.accident_case_id, session.garageId],
      )
    : [];

  const works = d.accident_case_id
    ? await sql<{
        description: string;
        work_date: string | null;
        estimated: boolean;
        photo_before: string | null;
        photo_after: string | null;
        parts_cost: string;
        material_cost: string;
        labor_hours: string;
        labor_rate: string;
        external_invoice: string;
      }>(
        `select * from accident_works where accident_case_id=$1 and garage_id=$2 order by work_date`,
        [d.accident_case_id, session.garageId],
      )
    : [];
  const sum = summarizeWorks(works);

  const vsCalc =
    d.purchase_calc_max_mid != null && d.purchase_price != null
      ? Number(d.purchase_calc_max_mid) - Number(d.purchase_price)
      : null;

  return (
    <div>
      <PageHeader
        title="Verkaufsdossier"
        subtitle={`${vehicle?.make || ""} ${vehicle?.model || ""}${vehicle?.plate ? ` · ${vehicle.plate}` : ""}`}
        actions={
          <div className="flex flex-wrap gap-2">
            {d.accident_case_id ? (
              <Link className="btn-secondary" href={`/unfall/${d.accident_case_id}`}>
                Unfallakte
              </Link>
            ) : null}
            <Link className="btn-secondary" href={`/bestand/${d.inventory_vehicle_id}`}>
              Bestand
            </Link>
            {d.sales_offer_id ? (
              <Link
                className="btn-primary"
                href={`/bestand/verkaufsofferten/${d.sales_offer_id}`}
              >
                Verkaufsofferte
              </Link>
            ) : null}
          </div>
        }
      />

      {sp.ok ? (
        <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Dossier {sp.ok}.
        </p>
      ) : null}

      <div className="mb-4 flex flex-wrap gap-2">
        <StatusBadge
          tone={
            d.status === "freigegeben" || d.status === "an_offerte" ? "ok" : "warn"
          }
        >
          {d.status}
        </StatusBadge>
        <StatusBadge>Einkauf {formatChf(d.purchase_price)}</StatusBadge>
        <StatusBadge>Ist-Kosten {formatChf(d.total_costs)}</StatusBadge>
        <StatusBadge tone="info">Kostendeckung {formatChf(d.cost_coverage)}</StatusBadge>
        <StatusBadge tone="ok">Erw. Marge {formatChf(d.expected_margin)}</StatusBadge>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel space-y-3 text-sm">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Öffentlich / überprüfbar
          </h3>
          <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">
            {d.public_summary || "–"}
          </pre>
          <div>
            <div className="font-medium">Schäden</div>
            <ul className="mt-1 list-disc pl-5">
              {parts.map((p, i) => (
                <li key={i}>
                  {p.part_name}
                  {p.position_note ? ` (${p.position_note})` : ""}: {p.condition_note || "–"}
                  {p.open_question ? ` · offen: ${p.open_question}` : ""}
                </li>
              ))}
              {parts.length === 0 ? <li>Keine Bauteile</li> : null}
            </ul>
          </div>
          <div>
            <div className="font-medium">Arbeiten</div>
            <ul className="mt-1 space-y-2">
              {works.map((w, i) => (
                <li key={i} className="rounded bg-slate-50 p-2">
                  {formatDate(w.work_date)} · {w.description}
                  <span className="text-[var(--muted)]">
                    {" "}
                    · {w.estimated ? "geschätzt" : "tatsächlich"}
                  </span>
                  <div className="mt-1 flex gap-1">
                    {w.photo_before ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={w.photo_before} alt="" className="h-16 w-24 rounded object-cover" />
                    ) : null}
                    {w.photo_after ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={w.photo_after} alt="" className="h-16 w-24 rounded object-cover" />
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </div>
          {vehicle?.photos?.[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={vehicle.photos[0]} alt="" className="w-full rounded-lg" />
          ) : null}
        </section>

        <section className="panel space-y-3 text-sm border-amber-200">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Intern (Kosten / Margen)
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="text-[var(--muted)]">Einkauf</div>
              <div className="font-medium">{formatChf(d.purchase_price)}</div>
            </div>
            <div>
              <div className="text-[var(--muted)]">Ankaufskalk. max. mittel</div>
              <div className="font-medium">{formatChf(d.purchase_calc_max_mid)}</div>
            </div>
            <div>
              <div className="text-[var(--muted)]">vs. Kalkulation</div>
              <div className="font-medium">
                {vsCalc != null ? formatChf(vsCalc) : "–"}
              </div>
            </div>
            <div>
              <div className="text-[var(--muted)]">Ist-Kosten Arbeiten</div>
              <div className="font-medium">{formatChf(sum.actual)}</div>
            </div>
            <div>
              <div className="text-[var(--muted)]">Schätzung noch offen</div>
              <div className="font-medium">{formatChf(sum.estimated)}</div>
            </div>
            <div>
              <div className="text-[var(--muted)]">Kostendeckung</div>
              <div className="font-medium">{formatChf(d.cost_coverage)}</div>
            </div>
            <div>
              <div className="text-[var(--muted)]">Angebot</div>
              <div className="font-medium">{formatChf(d.asking_price)}</div>
            </div>
            <div>
              <div className="text-[var(--muted)]">Erwartete Marge</div>
              <div className="font-medium text-emerald-800">
                {formatChf(d.expected_margin)}
              </div>
            </div>
            <div>
              <div className="text-[var(--muted)]">Erzielte Marge</div>
              <div className="font-medium">
                {d.achieved_margin != null ? formatChf(d.achieved_margin) : "noch offen"}
              </div>
            </div>
          </div>
          <pre className="whitespace-pre-wrap rounded-lg bg-amber-50 p-3 text-amber-950">
            {d.internal_notes || "–"}
          </pre>
          <p className="text-xs text-[var(--muted)]">
            Interne Zahlen erscheinen nicht in der freigegebenen Verkaufsofferte.
          </p>
        </section>
      </div>

      <form action={upsertSalesDossierAction} className="panel mt-4 grid gap-2">
        <input type="hidden" name="inventory_vehicle_id" value={d.inventory_vehicle_id} />
        {d.accident_case_id ? (
          <input type="hidden" name="accident_case_id" value={d.accident_case_id} />
        ) : null}
        <textarea
          className="input"
          name="public_summary"
          rows={4}
          defaultValue={d.public_summary || ""}
        />
        <textarea
          className="input"
          name="internal_notes"
          rows={2}
          defaultValue={d.internal_notes || ""}
        />
        <input
          className="input"
          name="asking_price"
          type="number"
          step="0.01"
          defaultValue={d.asking_price || ""}
        />
        <button className="btn-secondary" type="submit">
          Speichern
        </button>
      </form>

      <div className="mt-4 flex flex-wrap gap-2">
        {d.status === "entwurf" || !d.approved_version ? (
          <form action={approveSalesDossierAction}>
            <input type="hidden" name="dossier_id" value={d.id} />
            <button className="btn-primary" type="submit">
              Freigeben (ohne interne Margen)
            </button>
          </form>
        ) : null}
        {(d.status === "freigegeben" || d.approved_version) && !d.sales_offer_id ? (
          <form action={attachDossierToSalesOfferAction}>
            <input type="hidden" name="dossier_id" value={d.id} />
            <button className="btn-primary" type="submit">
              An Verkaufsofferte anhängen
            </button>
          </form>
        ) : null}
      </div>

      {d.approved_version ? (
        <section className="panel mt-4">
          <h3 className="mb-2 text-sm font-semibold uppercase text-[var(--muted)]">
            Freigegebene Fassung
          </h3>
          <pre className="whitespace-pre-wrap text-sm">{d.approved_version}</pre>
          {d.approved_at ? (
            <p className="mt-2 text-xs text-[var(--muted)]">
              Freigegeben {formatDate(d.approved_at)}
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
