import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, StatusBadge } from "@/components/ui";
import {
  addPurchaseComparableAction,
  convertPurchaseToInventoryAction,
  upsertPurchaseCandidateAction,
} from "@/lib/actions/purchase";
import { requireSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
import { formatChf } from "@/lib/format";
import { strongestFactors } from "@/lib/purchase";

export default async function AnkaufDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const c = await sqlOne<Record<string, string | number | null>>(
    `select * from purchase_candidates where id=$1 and garage_id=$2`,
    [id, session.garageId],
  );
  if (!c) notFound();

  const comps = await sql<Record<string, string | number | boolean | null>>(
    `select * from purchase_comparables where purchase_candidate_id=$1 and garage_id=$2 order by created_at desc`,
    [id, session.garageId],
  );

  const factors = strongestFactors({
    transport: Number(c.transport_cost || 0),
    parts: Number(c.parts_cost || 0),
    labor: Number(c.labor_cost || 0),
    external: Number(c.external_cost || 0),
    prep: Number(c.prep_cost || 0),
    other: Number(c.other_cost || 0),
    reserve: Number(c.reserve || 0),
    targetMargin: Number(c.target_margin || 0),
  });

  const asking = Number(c.asking_price || 0);
  const mid = Number(c.max_buy_mid || 0);
  const vsAsk =
    asking > 0
      ? mid >= asking
        ? "Limit ≥ verlangter Preis"
        : `Limit ${formatChf(mid)} unter verlangt ${formatChf(asking)}`
      : "Kein verlangter Preis";

  return (
    <div>
      <PageHeader
        title={`${c.make} ${c.model}`}
        subtitle="Ankaufskalkulation · Vergleichsfälle · Entscheid"
        actions={<Link className="btn-secondary" href="/ankauf">Liste</Link>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <StatusBadge tone="warn">{String(c.decision)}</StatusBadge>
        <StatusBadge>konservativ {formatChf(c.max_buy_conservative)}</StatusBadge>
        <StatusBadge tone="ok">mittel {formatChf(c.max_buy_mid)}</StatusBadge>
        <StatusBadge tone="info">optimistisch {formatChf(c.max_buy_optimistic)}</StatusBadge>
      </div>
      <p className="mb-4 text-sm">{vsAsk}. Stärkste Faktoren: {factors.map((f) => `${f.key} ${formatChf(f.value)}`).join(", ")}</p>

      <form action={upsertPurchaseCandidateAction} className="panel mb-4 grid gap-2 md:grid-cols-3">
        <input type="hidden" name="candidate_id" value={String(c.id)} />
        <input className="input" name="make" defaultValue={String(c.make)} required />
        <input className="input" name="model" defaultValue={String(c.model)} required />
        <input className="input" name="year" type="number" defaultValue={c.year ?? ""} />
        <input className="input" name="asking_price" type="number" step="0.01" defaultValue={c.asking_price ?? ""} />
        <input className="input" name="expected_sale_low" type="number" step="0.01" defaultValue={c.expected_sale_low ?? ""} />
        <input className="input" name="expected_sale_mid" type="number" step="0.01" defaultValue={c.expected_sale_mid ?? ""} />
        <input className="input" name="expected_sale_high" type="number" step="0.01" defaultValue={c.expected_sale_high ?? ""} />
        <input className="input" name="transport_cost" type="number" step="0.01" defaultValue={c.transport_cost ?? 0} />
        <input className="input" name="parts_cost" type="number" step="0.01" defaultValue={c.parts_cost ?? 0} />
        <input className="input" name="labor_cost" type="number" step="0.01" defaultValue={c.labor_cost ?? 0} />
        <input className="input" name="external_cost" type="number" step="0.01" defaultValue={c.external_cost ?? 0} />
        <input className="input" name="prep_cost" type="number" step="0.01" defaultValue={c.prep_cost ?? 0} />
        <input className="input" name="other_cost" type="number" step="0.01" defaultValue={c.other_cost ?? 0} />
        <input className="input" name="reserve" type="number" step="0.01" defaultValue={c.reserve ?? 0} />
        <input className="input" name="target_margin" type="number" step="0.01" defaultValue={c.target_margin ?? 0} />
        <textarea className="input md:col-span-3" name="damage_notes" rows={2} defaultValue={String(c.damage_notes || "")} />
        <select className="input" name="decision" defaultValue={String(c.decision)}>
          <option value="offen">Offen</option>
          <option value="pruefen">Prüfen</option>
          <option value="nachverhandeln">Nachverhandeln</option>
          <option value="kaufen">Kaufen</option>
          <option value="ablehnen">Ablehnen</option>
        </select>
        <input className="input md:col-span-2" name="decision_note" defaultValue={String(c.decision_note || "")} placeholder="Begründung" />
        <button className="btn-primary md:col-span-3" type="submit">Aktualisieren</button>
      </form>

      <section className="panel mb-4 space-y-2">
        <h3 className="text-sm font-semibold uppercase text-[var(--muted)]">Vergleichsangebote</h3>
        <p className="text-xs text-[var(--muted)]">Inserat ≠ erzielter Verkauf. Unfall vs. ohne bekannten Unfall markieren.</p>
        <ul className="space-y-2 text-sm">
          {comps.map((x) => (
            <li key={String(x.id)} className="border border-[var(--line)] bg-[var(--soft)] p-2">
              {String(x.make || "")} {String(x.model || "")} · {formatChf(x.price as string)}
              {x.is_listing ? " · Inserat" : " · Verkauf"}
              {x.accident_known ? " · Unfall bekannt" : ""}
              {x.source_url ? (
                <>
                  {" · "}
                  <a className="text-[var(--accent)]" href={String(x.source_url)} target="_blank" rel="noreferrer">
                    Link
                  </a>
                </>
              ) : null}
            </li>
          ))}
        </ul>
        <form action={addPurchaseComparableAction} className="grid gap-2 md:grid-cols-3 border-t border-[var(--line)] pt-3">
          <input type="hidden" name="candidate_id" value={String(c.id)} />
          <input className="input" name="source_url" placeholder="Link" />
          <input className="input" name="price" type="number" step="0.01" placeholder="Preis" />
          <input className="input" name="source_date" type="date" />
          <input className="input" name="make" placeholder="Marke" defaultValue={String(c.make)} />
          <input className="input" name="model" placeholder="Modell" defaultValue={String(c.model)} />
          <input className="input" name="mileage_km" type="number" placeholder="km" />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_listing" value="1" defaultChecked /> Inserat</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="accident_known" value="1" /> Unfall bekannt</label>
          <button className="btn-secondary" type="submit">Vergleich hinzufügen</button>
        </form>
      </section>

      {c.decision === "kaufen" || c.status === "aktiv" ? (
        <form action={convertPurchaseToInventoryAction}>
          <input type="hidden" name="candidate_id" value={String(c.id)} />
          <button className="btn-primary" type="submit">
            Bei Kauf → Bestand übernehmen (Fotos/Kalkulation)
          </button>
        </form>
      ) : null}
      {c.inventory_vehicle_id ? (
        <p className="mt-3 text-sm">
          Im Bestand:{" "}
          <Link className="text-[var(--accent)]" href={`/bestand/${c.inventory_vehicle_id}`}>
            öffnen
          </Link>
        </p>
      ) : null}
    </div>
  );
}
