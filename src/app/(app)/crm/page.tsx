import Link from "next/link";
import { PageHeader, PrimaryLink, StatusBadge, Empty } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import {
  LEAD_STATUS_LABELS,
  PRIORITY_LABELS,
  akquiseActionLabel,
  leadDisplayName,
} from "@/lib/crm";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/format";

export default async function CrmPage({
  searchParams,
}: {
  searchParams: Promise<{ imported?: string; skipped?: string }>;
}) {
  const session = await requireSession();
  const params = await searchParams;
  const leads = await sql<{
    id: string;
    lead_type: string;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
    email: string | null;
    industry: string | null;
    need_hint: string | null;
    source: string | null;
    priority: string;
    conversation_status: string;
    follow_up_at: string | null;
  }>(
    `select id, lead_type, company_name, first_name, last_name, email, industry,
            need_hint, source, priority, conversation_status, follow_up_at::text
     from crm_leads
     where garage_id = $1
     order by
       case when follow_up_at is not null and follow_up_at <= current_date then 0 else 1 end,
       priority = 'hoch' desc,
       updated_at desc nulls last,
       created_at desc`,
    [session.garageId],
  );

  const followUps = leads.filter(
    (l) =>
      l.follow_up_at &&
      ["antwort_offen", "rueckfrage", "gesendet", "interesse"].includes(
        l.conversation_status,
      ),
  );
  const unclear = await sql<{ c: number }>(
    `select count(*)::int as c from crm_mail_log
     where garage_id = $1 and needs_manual_review = true`,
    [session.garageId],
  );
  const drafts = await sql<{ c: number }>(
    `select count(*)::int as c from crm_mail_drafts
     where garage_id = $1 and status in ('entwurf','geprueft')`,
    [session.garageId],
  );

  return (
    <div>
      <PageHeader
        title="Akquise"
        subtitle="Firmen, Mailentwürfe, Antworten und Wiedervorlagen"
        actions={
          <div className="flex flex-wrap gap-2">
            <PrimaryLink href="/crm/import">Excel importieren</PrimaryLink>
            <Link className="btn-secondary" href="/crm/posteingang">
              Antworten
              {(unclear[0]?.c || 0) > 0 ? ` (${unclear[0].c})` : ""}
            </Link>
          </div>
        }
      />

      {params.imported ? (
        <p className="flash">
          Import: {params.imported} übernommen
          {params.skipped ? `, ${params.skipped} übersprungen` : ""}.
        </p>
      ) : null}

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="panel">
          <p className="text-sm text-[var(--muted)]">Wiedervorlagen fällig</p>
          <p className="mt-1 text-2xl font-semibold">{followUps.length}</p>
        </div>
        <div className="panel">
          <p className="text-sm text-[var(--muted)]">Mailentwürfe offen</p>
          <p className="mt-1 text-2xl font-semibold">
            {Number(drafts[0]?.c || 0)}
          </p>
        </div>
        <div className="panel">
          <p className="text-sm text-[var(--muted)]">Antworten ungeklärt</p>
          <p className="mt-1 text-2xl font-semibold">
            {Number(unclear[0]?.c || 0)}
          </p>
        </div>
      </div>

      {followUps.length > 0 ? (
        <section className="panel mb-4">
          <h3 className="mb-2 text-base font-semibold">Wiedervorlage</h3>
          <ul className="space-y-2 text-sm">
            {followUps.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2">
                <Link className="font-medium hover:underline" href={`/crm/leads/${l.id}`}>
                  {leadDisplayName(l)}
                </Link>
                <div className="flex items-center gap-2">
                  <span className="text-[var(--muted)]">
                    fällig {formatDate(l.follow_up_at)}
                  </span>
                  <StatusBadge>
                    {LEAD_STATUS_LABELS[l.conversation_status] ||
                      l.conversation_status}
                  </StatusBadge>
                  <Link href={`/crm/leads/${l.id}`} className="btn-ghost">
                    {akquiseActionLabel(l.conversation_status)}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="panel overflow-x-auto">
        <h3 className="mb-3 text-base font-semibold">Firmen</h3>
        {leads.length === 0 ? (
          <Empty>Noch keine Firmen. Excel-Firmenliste importieren.</Empty>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Firma / Kontakt</th>
                <th>Branche / Bedarf</th>
                <th>Quelle</th>
                <th>Priorität</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id}>
                  <td>
                    <Link
                      className="font-medium hover:underline"
                      href={`/crm/leads/${l.id}`}
                    >
                      {leadDisplayName(l)}
                    </Link>
                    <div className="text-[var(--muted)]">{l.email || "–"}</div>
                  </td>
                  <td>
                    {[l.industry, l.need_hint].filter(Boolean).join(" · ") || "–"}
                  </td>
                  <td>{l.source || "–"}</td>
                  <td>
                    <StatusBadge>
                      {PRIORITY_LABELS[l.priority] || l.priority}
                    </StatusBadge>
                  </td>
                  <td>
                    <StatusBadge>
                      {LEAD_STATUS_LABELS[l.conversation_status] ||
                        l.conversation_status}
                    </StatusBadge>
                  </td>
                  <td>
                    <Link href={`/crm/leads/${l.id}`} className="btn-ghost">
                      {akquiseActionLabel(l.conversation_status)}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
