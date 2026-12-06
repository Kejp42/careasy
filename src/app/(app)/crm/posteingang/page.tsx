import Link from "next/link";
import { PageHeader, StatusBadge } from "@/components/ui";
import { assignInboundMailAction } from "@/lib/actions/crm";
import { requireSession } from "@/lib/auth";
import { LEAD_STATUS_LABELS, leadDisplayName } from "@/lib/crm";
import { sql } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { AreaTabs, AKQUISE_TABS } from "@/components/AreaTabs";

export default async function PosteingangPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string }>;
}) {
  const session = await requireSession();
  const params = await searchParams;
  const mails = await sql<{
    id: string;
    from_email: string | null;
    subject: string;
    body: string;
    matched: boolean;
    needs_manual_review: boolean;
    lead_id: string | null;
    created_at: string;
  }>(
    `select id, from_email, subject, body, matched, needs_manual_review, lead_id, created_at
     from crm_mail_log
     where garage_id = $1 and direction = 'in'
     order by needs_manual_review desc, created_at desc`,
    [session.garageId],
  );
  const leads = await sql<{
    id: string;
    lead_type: string;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
  }>(
    `select id, lead_type, company_name, first_name, last_name
     from crm_leads where garage_id = $1
     order by coalesce(company_name, last_name, first_name)`,
    [session.garageId],
  );

  return (
    <div>
      <PageHeader
        title="Posteingang (Testmodus)"
        subtitle="Antworten zuordnen · unklare Treffer manuell prüfen"
        actions={
          <Link className="btn-secondary" href="/crm">
            Zum CRM
          </Link>
        }
      />
      <AreaTabs items={AKQUISE_TABS} activeHref="/crm/posteingang" />
      {params.ok ? (
        <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Zuordnung gespeichert.
        </p>
      ) : null}

      <div className="space-y-4">
        {mails.map((m) => (
          <section key={m.id} className="panel space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="font-medium">{m.subject}</div>
                <div className="text-sm text-[var(--muted)]">
                  von {m.from_email || "–"} · {formatDateTime(m.created_at)}
                </div>
              </div>
              <div className="flex gap-2">
                {m.needs_manual_review ? (
                  <StatusBadge tone="warn">manuell prüfen</StatusBadge>
                ) : null}
                {m.matched ? (
                  <StatusBadge tone="ok">zugeordnet</StatusBadge>
                ) : (
                  <StatusBadge tone="danger">unklar</StatusBadge>
                )}
              </div>
            </div>
            <p className="rounded-lg bg-slate-50 p-3 text-sm whitespace-pre-wrap">
              {m.body}
            </p>
            <form action={assignInboundMailAction} className="grid gap-3 sm:grid-cols-3">
              <input type="hidden" name="mail_id" value={m.id} />
              <label className="block text-sm sm:col-span-2">
                <span className="mb-1 block text-[var(--muted)]">Lead</span>
                <select
                  className="field"
                  name="lead_id"
                  defaultValue={m.lead_id || ""}
                  required
                >
                  <option value="" disabled>
                    Lead wählen
                  </option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {leadDisplayName(l)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-[var(--muted)]">Status</span>
                <select
                  className="field"
                  name="conversation_status"
                  defaultValue="interesse"
                >
                  {Object.entries(LEAD_STATUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <div className="sm:col-span-3">
                <button className="btn-primary" type="submit">
                  Zuordnen & Status setzen
                </button>
              </div>
            </form>
          </section>
        ))}
        {mails.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">Keine eingehenden Testmails.</p>
        ) : null}
      </div>
    </div>
  );
}
