import Link from "next/link";
import {
  AreaTabs,
  AKQUISE_TABS,
  buildReturnQuery,
} from "@/components/AreaTabs";
import { PageHeader, StatusBadge, Empty } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import {
  LEAD_STATUS_LABELS,
  akquiseActionLabel,
  leadDisplayName,
} from "@/lib/crm";
import { sql } from "@/lib/db";

function formatKm(km: number | null | undefined) {
  if (km == null || Number.isNaN(Number(km))) return "–";
  return `${String(Number(km)).replace(".", ",")} km`;
}

export default async function CrmPage({
  searchParams,
}: {
  searchParams: Promise<{
    imported?: string;
    skipped?: string;
    dist_from?: string;
    dist_to?: string;
    ort?: string;
    branche?: string;
    email?: string;
    status?: string;
  }>;
}) {
  const session = await requireSession();
  const params = await searchParams;
  const distFrom = params.dist_from?.trim() || "";
  const distTo = params.dist_to?.trim() || "";
  const ort = params.ort?.trim() || "";
  const branche = params.branche?.trim() || "";
  const email = params.email?.trim() || "";
  const status = params.status?.trim() || "";

  const clauses: string[] = ["garage_id = $1"];
  const values: unknown[] = [session.garageId];
  let i = 2;

  if (distFrom !== "") {
    clauses.push(`distance_km >= $${i++}`);
    values.push(Number(distFrom));
  }
  if (distTo !== "") {
    clauses.push(`distance_km <= $${i++}`);
    values.push(Number(distTo));
  }
  if (ort !== "") {
    clauses.push(`city ilike $${i++}`);
    values.push(`%${ort}%`);
  }
  if (branche !== "") {
    clauses.push(`industry ilike $${i++}`);
    values.push(`%${branche}%`);
  }
  if (email !== "") {
    clauses.push(`email ilike $${i++}`);
    values.push(`%${email}%`);
  }
  if (status !== "") {
    clauses.push(`conversation_status = $${i++}`);
    values.push(status);
  }

  const leads = await sql<{
    id: string;
    lead_type: string;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
    email: string | null;
    industry: string | null;
    need_hint: string | null;
    city: string | null;
    distance_km: string | null;
    conversation_status: string;
    follow_up_at: string | null;
  }>(
    `select id, lead_type, company_name, first_name, last_name, email, industry,
            need_hint, city, distance_km::text, conversation_status, follow_up_at::text
     from crm_leads
     where ${clauses.join(" and ")}
     order by
       case when follow_up_at is not null and follow_up_at <= current_date then 0 else 1 end,
       distance_km nulls last,
       updated_at desc nulls last,
       created_at desc`,
    values,
  );

  const unclear = await sql<{ c: number }>(
    `select count(*)::int as c from crm_mail_log
     where garage_id = $1 and needs_manual_review = true`,
    [session.garageId],
  );

  const returnQs = buildReturnQuery({
    dist_from: distFrom,
    dist_to: distTo,
    ort,
    branche,
    email,
    status,
  });

  const industries = [
    ...new Set(leads.map((l) => l.industry).filter(Boolean) as string[]),
  ].sort();

  return (
    <div>
      <PageHeader
        title="Akquise"
        subtitle="Firmenliste · Distanz, Ort, Branche, E-Mail, Status"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link className="btn-secondary" href="/crm/import">
              Excel importieren
            </Link>
            <Link className="btn-ghost" href="/crm/posteingang">
              Antworten
              {(unclear[0]?.c || 0) > 0 ? ` (${unclear[0].c})` : ""}
            </Link>
          </div>
        }
      />

      <AreaTabs items={AKQUISE_TABS} activeHref="/crm" />

      {params.imported ? (
        <p className="flash">
          Import: {params.imported} übernommen
          {params.skipped ? `, ${params.skipped} übersprungen` : ""}.
        </p>
      ) : null}

      <form
        method="get"
        className="mb-5 grid gap-3 border border-[var(--line)] p-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <label className="text-sm">
          <span className="mb-1 block text-[var(--muted)]">Distanz von (km)</span>
          <input
            className="field"
            name="dist_from"
            type="number"
            step="0.1"
            min="0"
            defaultValue={distFrom}
            placeholder="0"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-[var(--muted)]">Distanz bis (km)</span>
          <input
            className="field"
            name="dist_to"
            type="number"
            step="0.1"
            min="0"
            defaultValue={distTo}
            placeholder="5"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-[var(--muted)]">Ort</span>
          <input className="field" name="ort" defaultValue={ort} placeholder="Mellingen" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-[var(--muted)]">Branche</span>
          <input
            className="field"
            name="branche"
            defaultValue={branche}
            placeholder="Gartenbau"
            list="branche-list"
          />
          <datalist id="branche-list">
            {industries.map((ind) => (
              <option key={ind} value={ind} />
            ))}
            <option value="Gartenbau" />
          </datalist>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-[var(--muted)]">E-Mail</span>
          <input
            className="field"
            name="email"
            type="search"
            defaultValue={email}
            placeholder="marco.keller@"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-[var(--muted)]">Status</span>
          <select className="field" name="status" defaultValue={status}>
            <option value="">Alle</option>
            {Object.entries(LEAD_STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-3">
          <button className="btn-primary" type="submit">
            Filtern
          </button>
          <Link href="/crm" className="btn-ghost">
            Zurücksetzen
          </Link>
        </div>
      </form>

      {leads.length === 0 ? (
        <Empty>Keine Firmen für diese Filter. Excel-Firmenliste importieren.</Empty>
      ) : (
        <ul className="border-t border-[var(--line)]">
          {leads.map((l) => {
            const detailHref = `/crm/leads/${l.id}${returnQs ? `?from=${encodeURIComponent(`/crm${returnQs}`)}` : ""}`;
            return (
              <li key={l.id} className="list-row">
                <div className="min-w-0 flex-1">
                  <Link
                    className="font-medium hover:underline"
                    href={detailHref}
                  >
                    {leadDisplayName(l)}
                  </Link>
                  <p className="mt-0.5 text-sm text-[var(--muted)]">
                    {[l.industry, l.city, formatKm(l.distance_km != null ? Number(l.distance_km) : null)]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <div className="mt-1.5">
                    <StatusBadge>
                      {LEAD_STATUS_LABELS[l.conversation_status] ||
                        l.conversation_status}
                    </StatusBadge>
                  </div>
                </div>
                <Link href={detailHref} className="btn-primary shrink-0">
                  {akquiseActionLabel(l.conversation_status)}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
