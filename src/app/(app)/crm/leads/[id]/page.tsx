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
  akquiseActionLabel,
  akquiseSuggestion,
  buildAcquisitionMail,
  leadDisplayName,
  parseGarageServices,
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
    from?: string;
    prepare?: string;
    error?: string;
  }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const sp = await searchParams;
  const backHref = sp.from && sp.from.startsWith("/") ? sp.from : "/crm";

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
    distance_km: string | null;
  }>(`select * from crm_leads where id = $1 and garage_id = $2`, [
    id,
    session.garageId,
  ]);
  if (!lead) notFound();

  const garage = await getGarage(session);
  const services = parseGarageServices(garage.services_text);
  const suggested = buildAcquisitionMail({
    garageName: garage.legal_name,
    leadName: leadDisplayName(lead),
    contactFirst: lead.first_name,
    contactLast: lead.last_name,
    industry: lead.industry,
    needHint: lead.need_hint,
  });
  const intro =
    garage.short_intro ||
    `${garage.legal_name} in ${garage.city} – Werkstattpartner in Ihrer Nähe.`;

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

  const lastInbound = interactions.find((i) => i.direction === "in");
  const canSend =
    activeDraft?.status === "geprueft" || activeDraft?.status === "gesendet_test";
  const mailboxConnected = false;
  const suggestion = akquiseSuggestion({
    status: lead.conversation_status,
    industry: lead.industry,
    needHint: lead.need_hint,
    city: lead.city,
    distanceKm: lead.distance_km != null ? Number(lead.distance_km) : null,
    followUpAt: lead.follow_up_at,
  });

  const showPrepare =
    sp.prepare === "1" ||
    lead.conversation_status === "neu" ||
    lead.conversation_status === "entwurf" ||
    !!activeDraft;

  const status = lead.conversation_status;
  const followUpDue =
    lead.follow_up_at &&
    new Date(lead.follow_up_at) <= new Date(new Date().toDateString());

  return (
    <div className="space-y-6">
      <PageHeader
        title={leadDisplayName(lead)}
        subtitle={[lead.email, lead.phone, lead.city, lead.industry]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <Link className="btn-secondary" href={backHref}>
            Zurück zur Liste
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge>
          {LEAD_STATUS_LABELS[status] || status}
        </StatusBadge>
        {lead.distance_km != null ? (
          <StatusBadge>
            {String(Number(lead.distance_km)).replace(".", ",")} km
          </StatusBadge>
        ) : null}
        {lead.follow_up_at ? (
          <span className="text-sm text-[var(--muted)]">
            Wiedervorlage {formatDate(lead.follow_up_at)}
            {followUpDue ? " · fällig" : ""}
          </span>
        ) : null}
      </div>

      {sp.sent ? (
        <p className="flash">
          Testversand protokolliert (kein Live-Versand). Status jetzt: Antwort
          offen – erst nach Versand.
        </p>
      ) : null}
      {sp.error ? (
        <p className="flash-warn">{decodeURIComponent(sp.error)}</p>
      ) : null}
      {sp.reply ? (
        <p className="flash">Testantwort dem Gespräch zugeordnet.</p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_240px]">
        <div className="space-y-6">
          {/* Status → Hauptaktion */}
          <section className="space-y-3 border border-[var(--line)] p-4">
            <h3 className="text-base font-semibold">
              {akquiseActionLabel(status)}
            </h3>

            {status === "antwort_offen" || status === "gesendet" ? (
              <div className="space-y-2 text-sm">
                <p>
                  Versanddatum:{" "}
                  {interactions.find((i) => i.direction === "out")?.created_at
                    ? formatDateTime(
                        interactions.find((i) => i.direction === "out")!
                          .created_at,
                      )
                    : "–"}
                </p>
                {followUpDue ? (
                  <p className="font-medium">Nachfassen ist fällig.</p>
                ) : (
                  <p className="text-[var(--muted)]">
                    Antwort noch offen
                    {lead.follow_up_at
                      ? ` · Wiedervorlage ${formatDate(lead.follow_up_at)}`
                      : ""}
                    .
                  </p>
                )}
                <Link
                  href={`/crm/leads/${lead.id}?prepare=1&from=${encodeURIComponent(backHref)}`}
                  className="btn-primary"
                >
                  Nachfass-Mail vorbereiten
                </Link>
              </div>
            ) : null}

            {status === "interesse" || status === "rueckfrage" ? (
              <div className="space-y-3">
                {lastInbound ? (
                  <div className="hint-box whitespace-pre-wrap">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide">
                      Originalantwort
                    </p>
                    {lastInbound.body}
                  </div>
                ) : (
                  <p className="text-sm text-[var(--muted)]">
                    Noch keine eingehende Antwort im Verlauf.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/crm/leads/${lead.id}?prepare=1&from=${encodeURIComponent(backHref)}`}
                    className="btn-primary"
                  >
                    Antwort vorbereiten
                  </Link>
                  <Link href="/offerten/neu" className="btn-secondary">
                    Offerte auswählen
                  </Link>
                </div>
              </div>
            ) : null}

            {status === "zusage" && !lead.customer_id ? (
              <form action={convertLeadAction} className="space-y-3">
                <input type="hidden" name="lead_id" value={lead.id} />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="create_offer" />
                  Optional Serviceofferte anlegen
                </label>
                <button className="btn-primary" type="submit">
                  Als Kunde übernehmen
                </button>
              </form>
            ) : null}

            {lead.customer_id ? (
              <Link className="btn-primary" href={`/kunden/${lead.customer_id}`}>
                Zum Kunden
              </Link>
            ) : null}

            {(status === "neu" ||
              status === "entwurf" ||
              showPrepare ||
              sp.prepare === "1") &&
            status !== "zusage" ? (
              <div className="space-y-3 border-t border-[var(--line)] pt-4">
                {!activeDraft ? (
                  <form action={createMailDraftAction} className="space-y-3">
                    <input type="hidden" name="lead_id" value={lead.id} />
                    {sp.from ? (
                      <input type="hidden" name="from" value={sp.from} />
                    ) : null}
                    <label className="block text-sm">
                      <span className="mb-1 block text-[var(--muted)]">
                        Leistung
                      </span>
                      <select
                        className="field"
                        name="need_hint"
                        defaultValue={lead.need_hint || services[0]}
                      >
                        {services.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Field
                      label="Branche"
                      name="industry"
                      defaultValue={lead.industry || ""}
                    />
                    <input type="hidden" name="email_display" value={lead.email || ""} />
                    <label className="block text-sm">
                      <span className="mb-1 block text-[var(--muted)]">
                        Betreff
                      </span>
                      <input
                        className="field"
                        name="subject"
                        defaultValue={suggested.subject}
                      />
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block text-[var(--muted)]">
                        Entwurf (Garage-Vorstellung + Angebot)
                      </span>
                      <textarea
                        className="field"
                        name="body"
                        rows={10}
                        defaultValue={`${intro}

${suggested.body}`}
                      />
                    </label>
                    <button className="btn-primary" type="submit">
                      Entwurf speichern
                    </button>
                  </form>
                ) : (
                  <div className="space-y-3">
                    <StatusBadge>
                      {activeDraft.status === "gesendet_test"
                        ? "Versendet (Test)"
                        : activeDraft.status === "geprueft"
                          ? "Geprüft · bereit zum Versand"
                          : "Entwurf · Prüfung nötig"}
                    </StatusBadge>
                    <form action={reviewMailDraftAction} className="space-y-3">
                      <input type="hidden" name="draft_id" value={activeDraft.id} />
                      <input type="hidden" name="lead_id" value={lead.id} />
                      {sp.from ? (
                        <input type="hidden" name="from" value={sp.from} />
                      ) : null}
                      <label className="block text-sm">
                        <span className="mb-1 block text-[var(--muted)]">
                          Empfänger
                        </span>
                        <input
                          className="field"
                          name="to_email"
                          defaultValue={lead.email || ""}
                          readOnly
                        />
                      </label>
                      <label className="block text-sm">
                        <span className="mb-1 block text-[var(--muted)]">
                          Betreff
                        </span>
                        <input
                          className="field"
                          name="subject"
                          defaultValue={activeDraft.subject}
                        />
                      </label>
                      <label className="block text-sm">
                        <span className="mb-1 block text-[var(--muted)]">
                          Text
                        </span>
                        <textarea
                          className="field"
                          name="body"
                          rows={10}
                          defaultValue={activeDraft.body}
                        />
                      </label>
                      {activeDraft.status === "entwurf" ? (
                        <button className="btn-primary" type="submit">
                          Prüfung speichern
                        </button>
                      ) : activeDraft.status !== "gesendet_test" ? (
                        <button className="btn-secondary" type="submit">
                          Prüfung aktualisieren
                        </button>
                      ) : null}
                    </form>
                    {activeDraft.status !== "gesendet_test" ? (
                      <div className="space-y-2">
                        {canSend ? (
                          <form action={sendMailTestAction}>
                            <input
                              type="hidden"
                              name="draft_id"
                              value={activeDraft.id}
                            />
                            <input type="hidden" name="lead_id" value={lead.id} />
                            {sp.from ? (
                              <input type="hidden" name="from" value={sp.from} />
                            ) : null}
                            <button className="btn-primary" type="submit">
                              {mailboxConnected
                                ? "Einzeln versenden"
                                : "Testversand (Protokoll)"}
                            </button>
                          </form>
                        ) : (
                          <p className="text-sm text-[var(--muted)]">
                            Nächster Schritt: Prüfung speichern, danach Versand.
                          </p>
                        )}
                        <p className="hint-box">
                          Testmodus – kein Live-Versand.{" "}
                          {!mailboxConnected ? (
                            <>
                              Entwurf gespeichert.{" "}
                              <Link href="/einstellungen" className="btn-link">
                                Postfach verbinden
                              </Link>
                            </>
                          ) : null}
                        </p>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            ) : null}
          </section>

          {/* Testantwort / Simulation – nur wenn sinnvoll */}
          {["gesendet", "antwort_offen", "entwurf", "neu"].includes(status) ? (
            <section className="space-y-3 border border-[var(--line)] p-4">
              <h3 className="text-base font-semibold">Testantwort (Simulation)</h3>
              <p className="text-xs text-[var(--muted)]">
                Testmodus – kein Live-Posteingang.
              </p>
              <form action={simulateReplyAction} className="space-y-3">
                <input type="hidden" name="lead_id" value={lead.id} />
                {sp.from ? (
                  <input type="hidden" name="from" value={sp.from} />
                ) : null}
                <label className="block text-sm">
                  <span className="mb-1 block text-[var(--muted)]">Neuer Status</span>
                  <select
                    className="field"
                    name="conversation_status"
                    defaultValue="interesse"
                  >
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
                    rows={3}
                    defaultValue="Danke – wir haben Interesse an einem unverbindlichen Angebot."
                  />
                </label>
                <button className="btn-secondary" type="submit">
                  Antwort zuordnen
                </button>
              </form>
            </section>
          ) : null}

          <section>
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
              Verlauf
            </h3>
            {interactions.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">Noch keine Interaktionen.</p>
            ) : (
              <ul className="space-y-3 border-t border-[var(--line)] pt-3">
                {interactions.map((i) => (
                  <li key={i.id} className="text-sm">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="font-medium">
                        {i.direction === "out" ? "Ausgang" : "Eingang"} ·{" "}
                        {i.channel}
                        {i.subject ? ` · ${i.subject}` : ""}
                      </span>
                      <span className="text-[var(--muted)]">
                        {formatDateTime(i.created_at)}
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

        <aside className="space-y-4">
          {suggestion ? (
            <div className="hint-box">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-[var(--ink)]">
                {suggestion.title}
              </p>
              <p>{suggestion.reason}</p>
            </div>
          ) : null}
          <div className="text-sm text-[var(--muted)]">
            <p>
              Priorität: {PRIORITY_LABELS[lead.priority] || lead.priority}
            </p>
            {lead.source ? <p className="mt-1">Quelle: {lead.source}</p> : null}
            {lead.notes ? <p className="mt-2">{lead.notes}</p> : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
