import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, StatusBadge, Field } from "@/components/ui";
import {
  convertLeadAction,
  createMailDraftAction,
  reviewMailDraftAction,
  sendMailTestAction,
  simulateReplyAction,
} from "@/lib/actions/crm";
import { requireSession } from "@/lib/auth";
import {
  LEAD_STATUS_LABELS,
  PRIORITY_LABELS,
  buildAcquisitionMail,
  leadDisplayName,
} from "@/lib/crm";
import { sql, sqlOne } from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/format";
import { getGarage } from "@/lib/garage";

export default async function LeadDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    draft?: string;
    reviewed?: string;
    sent?: string;
    reply?: string;
  }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const sp = await searchParams;
  const lead = await sqlOne<{
    id: string;
    lead_type: string;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
    email: string | null;
    phone: string | null;
    industry: string | null;
    need_hint: string | null;
    source: string | null;
    priority: string;
    conversation_status: string;
    follow_up_at: string | null;
    customer_id: string | null;
    city: string | null;
    contact_role: string | null;
    notes: string | null;
  }>(`select * from crm_leads where id = $1 and garage_id = $2`, [
    id,
    session.garageId,
  ]);
  if (!lead) notFound();

  const garage = await getGarage(session);
  const suggested = buildAcquisitionMail({
    garageName: garage.legal_name,
    leadName: leadDisplayName(lead),
    contactFirst: lead.first_name,
    contactLast: lead.last_name,
    industry: lead.industry,
    needHint: lead.need_hint,
  });

  const drafts = await sql<{
    id: string;
    subject: string;
    body: string;
    status: string;
    reviewed_by: string | null;
    created_at: string;
  }>(
    `select id, subject, body, status, reviewed_by, created_at
     from crm_mail_drafts where lead_id = $1 and garage_id = $2
     order by created_at desc`,
    [id, session.garageId],
  );
  const activeDraft =
    drafts.find((d) => d.id === sp.draft) ||
    drafts.find((d) => d.status !== "gesendet_test") ||
    drafts[0] ||
    null;

  const interactions = await sql<{
    id: string;
    channel: string;
    direction: string;
    subject: string | null;
    body: string | null;
    status_snapshot: string | null;
    created_at: string;
  }>(
    `select id, channel, direction, subject, body, status_snapshot, created_at
     from crm_interactions where lead_id = $1 and garage_id = $2
     order by created_at desc`,
    [id, session.garageId],
  );

  const canSend =
    activeDraft?.status === "geprueft" || activeDraft?.status === "gesendet_test";
  const integrationNote =
    "Versand nur nach Freigabe · aktuell Testmodus (kein Live-Anbieter verbunden).";

  return (
    <div>
      <PageHeader
        title={leadDisplayName(lead)}
        subtitle={[lead.email, lead.phone, lead.city, lead.source]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <Link className="btn-secondary" href="/crm">
            Alle Firmen
          </Link>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <StatusBadge>
          {LEAD_STATUS_LABELS[lead.conversation_status] || lead.conversation_status}
        </StatusBadge>
        <StatusBadge>{PRIORITY_LABELS[lead.priority] || lead.priority}</StatusBadge>
        {lead.industry ? <StatusBadge>{lead.industry}</StatusBadge> : null}
        {lead.need_hint ? <StatusBadge>{lead.need_hint}</StatusBadge> : null}
        {lead.follow_up_at ? (
          <span className="text-sm text-[var(--muted)]">
            Wiedervorlage {formatDate(lead.follow_up_at)}
          </span>
        ) : null}
      </div>

      {sp.sent ? (
        <p className="flash">
          Testversand protokolliert. Status in der Firmenakte: Antwort offen.
          Kontaktiert erst nach erfolgreicher Übergabe an den Mail-Anbieter.
        </p>
      ) : null}
      {sp.reply ? (
        <p className="flash">Testantwort dem Gespräch zugeordnet.</p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel space-y-3">
          <h3 className="text-base font-semibold">Akquise-Mail</h3>
          <p className="text-xs text-[var(--muted)]">{integrationNote}</p>
          {!activeDraft ? (
            <form action={createMailDraftAction} className="space-y-3">
              <input type="hidden" name="lead_id" value={lead.id} />
              <Field
                label="Empfänger (E-Mail)"
                name="email_display"
                defaultValue={lead.email || ""}
                placeholder="aus Firmenakte"
              />
              <Field label="Branche" name="industry" defaultValue={lead.industry || ""} />
              <Field label="Bedarf" name="need_hint" defaultValue={lead.need_hint || ""} />
              <label className="block text-sm">
                <span className="mb-1 block text-[var(--muted)]">Betreff</span>
                <input className="field" name="subject" defaultValue={suggested.subject} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-[var(--muted)]">Text</span>
                <textarea className="field" name="body" rows={8} defaultValue={suggested.body} />
              </label>
              <p className="text-xs text-[var(--muted)]">
                Vorlage nutzt Firmen- und Garagenprofil. KI-Texte nur mit belegten
                Firmendaten.
              </p>
              <button className="btn-primary" type="submit">
                Mail vorbereiten
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              <StatusBadge>
                {activeDraft.status === "gesendet_test"
                  ? "Versendet (Test)"
                  : activeDraft.status === "geprueft"
                    ? "Freigegeben"
                    : "Entwurf bereit"}
              </StatusBadge>
              <form action={reviewMailDraftAction} className="space-y-3">
                <input type="hidden" name="draft_id" value={activeDraft.id} />
                <input type="hidden" name="lead_id" value={lead.id} />
                <label className="block text-sm">
                  <span className="mb-1 block text-[var(--muted)]">Empfänger</span>
                  <input
                    className="field"
                    name="to_email"
                    defaultValue={lead.email || ""}
                    readOnly
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-[var(--muted)]">Betreff</span>
                  <input
                    className="field"
                    name="subject"
                    defaultValue={activeDraft.subject}
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-[var(--muted)]">Text</span>
                  <textarea
                    className="field"
                    name="body"
                    rows={8}
                    defaultValue={activeDraft.body}
                  />
                </label>
                {activeDraft.status !== "gesendet_test" ? (
                  <button className="btn-secondary" type="submit">
                    Freigabe speichern
                  </button>
                ) : null}
              </form>
              {activeDraft.status !== "gesendet_test" ? (
                canSend ? (
                  <form action={sendMailTestAction}>
                    <input type="hidden" name="draft_id" value={activeDraft.id} />
                    <input type="hidden" name="lead_id" value={lead.id} />
                    <button className="btn-primary" type="submit">
                      Nach Freigabe versenden (Test)
                    </button>
                    <p className="mt-2 text-xs text-[var(--muted)]">
                      Status wird erst nach erfolgreicher Übergabe auf «Kontaktiert»
                      gesetzt. Live-Anbieter: nicht verbunden.
                    </p>
                  </form>
                ) : (
                  <p className="text-sm text-[var(--muted)]">
                    Versand gesperrt, bis die Freigabe gespeichert ist.
                  </p>
                )
              ) : null}
            </div>
          )}
        </section>

        <section className="panel space-y-3">
          <h3 className="text-base font-semibold">Testantwort zuordnen</h3>
          <form action={simulateReplyAction} className="space-y-3">
            <input type="hidden" name="lead_id" value={lead.id} />
            <label className="block text-sm">
              <span className="mb-1 block text-[var(--muted)]">Neuer Status</span>
              <select className="field" name="conversation_status" defaultValue="interesse">
                <option value="antwort_offen">Antwort offen</option>
                <option value="rueckfrage">Rückfrage</option>
                <option value="interesse">Interesse</option>
                <option value="absage">Absage</option>
                <option value="zusage">Zusage</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-[var(--muted)]">Antworttext</span>
              <textarea
                className="field"
                name="body"
                rows={4}
                defaultValue="Danke – wir haben Interesse an einem unverbindlichen Angebot."
              />
            </label>
            <button className="btn-secondary" type="submit">
              Antwort dem Gespräch zuordnen
            </button>
          </form>

          <div className="border-t border-[var(--line)] pt-3">
            <h3 className="mb-2 text-base font-semibold">Zusage → Kunde</h3>
            {lead.customer_id ? (
              <Link className="btn-primary" href={`/kunden/${lead.customer_id}`}>
                Zum Kunden
              </Link>
            ) : (
              <form action={convertLeadAction} className="space-y-3">
                <input type="hidden" name="lead_id" value={lead.id} />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="create_offer" />
                  Optional Serviceofferte anlegen
                </label>
                <button className="btn-primary" type="submit">
                  Als Kunde übernehmen (Verlauf erhalten)
                </button>
              </form>
            )}
          </div>
        </section>

        <section className="panel lg:col-span-2">
          <h3 className="mb-3 text-base font-semibold">Gesprächsverlauf / Firmenakte</h3>
          {interactions.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">Noch keine Interaktionen.</p>
          ) : (
            <ul className="space-y-3">
              {interactions.map((i) => (
                <li key={i.id} className="rounded-lg border border-[var(--line)] bg-[var(--soft)] p-3 text-sm">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-medium">
                      {i.direction === "out" ? "Ausgang" : "Eingang"} · {i.channel}
                      {i.subject ? ` · ${i.subject}` : ""}
                    </span>
                    <span className="text-[var(--muted)]">
                      {formatDateTime(i.created_at)}
                      {i.status_snapshot
                        ? ` · ${LEAD_STATUS_LABELS[i.status_snapshot] || i.status_snapshot}`
                        : ""}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[var(--muted)]">
                    {i.body}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
