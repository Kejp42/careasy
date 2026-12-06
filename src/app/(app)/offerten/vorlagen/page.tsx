import Link from "next/link";
import { PageHeader, StatusBadge } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatChf } from "@/lib/format";
import { AreaTabs, BUERO_TABS } from "@/components/AreaTabs";

export default async function VorlagenPage() {
  const session = await requireSession();
  const templates = await sql<{
    code: string;
    name: string;
    description: string | null;
    guideline_price: string | null;
    typical_labor_min: number | null;
    typical_parts_cost: string | null;
    notes: string | null;
  }>(
    `select code, name, description, guideline_price, typical_labor_min, typical_parts_cost, notes
     from price_templates
     where garage_id = $1 and active = true
     order by sort_order, name`,
    [session.garageId],
  );
  const counts = await sql<{ template_code: string; c: number }>(
    `select template_code, count(*)::int as c
     from price_comparables where garage_id = $1
     group by template_code`,
    [session.garageId],
  );
  const countMap = Object.fromEntries(counts.map((c) => [c.template_code, c.c]));

  return (
    <div>
      <PageHeader
        title="Offertenvorlagen"
        subtitle="Service, Radwechsel, Reifenmontage, Reifenhotel, Innenreinigung – Radwechsel und Montage klar getrennt"
        actions={
          <Link className="btn-primary" href="/offerten/neu">
            Neue Offerte
          </Link>
        }
      />
      <AreaTabs items={BUERO_TABS} activeHref="/offerten/vorlagen" />
      <div className="grid gap-4 md:grid-cols-2">
        {templates.map((t) => (
          <section key={t.code} className="panel space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="font-display text-xl font-semibold">{t.name}</h3>
              <StatusBadge tone="info">{t.code}</StatusBadge>
            </div>
            <p className="text-sm text-[var(--muted)]">{t.description}</p>
            {t.code === "radwechsel" ? (
              <StatusBadge tone="warn">ohne Reifenmontage auf Felge</StatusBadge>
            ) : null}
            {t.code === "reifenmontage" ? (
              <StatusBadge tone="ok">inkl. Demontage/Montage/Wuchten</StatusBadge>
            ) : null}
            <div className="text-sm">
              Richtpreis{" "}
              <span className="font-semibold">
                {t.guideline_price != null ? formatChf(t.guideline_price) : "–"}
              </span>
              {t.typical_labor_min ? ` · ca. ${t.typical_labor_min} Min.` : ""}
              {t.typical_parts_cost
                ? ` · Teile ca. ${formatChf(t.typical_parts_cost)}`
                : ""}
            </div>
            <div className="text-sm text-[var(--muted)]">
              Vergleichsfälle: {countMap[t.code] || 0}
              {t.notes ? ` · ${t.notes}` : ""}
            </div>
            <Link
              className="btn-secondary inline-flex"
              href={`/offerten/neu?template=${t.code}`}
            >
              Offerte mit dieser Leistung
            </Link>
          </section>
        ))}
      </div>
    </div>
  );
}
