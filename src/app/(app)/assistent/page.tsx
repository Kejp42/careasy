import Link from "next/link";
import { PageHeader, StatusBadge } from "@/components/ui";
import {
  askAssistantAction,
  refreshAssistantDraftsAction,
  reviewAssistantDraftAction,
} from "@/lib/actions/ai";
import { getAiStatus } from "@/lib/ai";
import {
  answerAssistantQuestion,
  buildRevenueSuggestions,
} from "@/lib/assistant";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatChf, formatDateTime } from "@/lib/format";

export default async function AssistentPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    drafts?: string;
    ok?: string;
  }>;
}) {
  const session = await requireSession();
  const params = await searchParams;
  const ai = await getAiStatus(session.garageId);
  const question = params.q?.trim() || "";
  const answer = question
    ? await answerAssistantQuestion(session.garageId, question)
    : await answerAssistantQuestion(
        session.garageId,
        "Kurzüberblick Werkstattlage",
      );
  const suggestions = await buildRevenueSuggestions(session.garageId);
  const drafts = await sql<{
    id: string;
    draft_type: string;
    title: string;
    summary: string | null;
    rationale: string | null;
    status: string;
    payload_json: string;
    created_at: string;
    reviewed_by: string | null;
  }>(
    `select * from assistant_drafts
     where garage_id = $1
     order by
       case status when 'vorgeschlagen' then 0 when 'freigegeben' then 1 else 2 end,
       created_at desc
     limit 20`,
    [session.garageId],
  );

  const examples = [
    "Haben wir heute zwei Stunden für einen Service frei?",
    "Welche Abholungen sind gefährdet?",
    "Offene Offerten diese Woche?",
  ];

  return (
    <div>
      <PageHeader
        title="Assistent"
        subtitle="Kapazität, Termine, Offerten und Umsatzvorschläge – mit Freigabe durch Mitarbeitende"
        actions={
          <Link className="btn-secondary" href="/einstellungen">
            KI-Einstellungen
          </Link>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <StatusBadge tone={ai.connected ? "ok" : "warn"}>
          {ai.connected ? "KI verbunden" : "KI nicht verbunden"}
        </StatusBadge>
        <StatusBadge>
          {ai.provider} / {ai.model}
        </StatusBadge>
        {ai.hasKey ? (
          <StatusBadge tone="info">Schlüssel {ai.keyHint}</StatusBadge>
        ) : (
          <StatusBadge>Kein API-Schlüssel</StatusBadge>
        )}
        <StatusBadge>
          Nutzung {ai.usageCount}
          {ai.monthlyLimit != null
            ? ` · Limit CHF ${ai.monthlyLimit.toFixed(2)}`
            : ""}
        </StatusBadge>
      </div>
      <p className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
        {ai.banner}
      </p>

      {params.ok ? (
        <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Entwurf: {params.ok}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Fragen zur Werkstatt
          </h3>
          <form action={askAssistantAction} className="space-y-2">
            <textarea
              className="input min-h-[88px]"
              name="question"
              placeholder="z. B. Haben wir heute zwei Stunden für einen Service frei?"
              defaultValue={question}
              required
            />
            <button className="btn-primary" type="submit">
              Frage beantworten
            </button>
          </form>
          <div className="flex flex-wrap gap-2 text-sm">
            {examples.map((ex) => (
              <Link
                key={ex}
                className="rounded-md bg-slate-100 px-2 py-1 hover:bg-slate-200"
                href={`/assistent?q=${encodeURIComponent(ex)}`}
              >
                {ex}
              </Link>
            ))}
          </div>
        </section>

        <section className="panel space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
              Antwort
            </h3>
            <StatusBadge tone={answer.kiConnected ? "ok" : "warn"}>
              {answer.mode === "deterministic" ? "Deterministisch" : "KI"}
            </StatusBadge>
          </div>
          <p className="font-display text-xl font-semibold">{answer.headline}</p>
          <p className="text-sm text-[var(--muted)]">{answer.explanation}</p>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            {answer.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2 pt-1">
            {answer.links.map((l) => (
              <Link key={l.href} className="btn-secondary" href={l.href}>
                {l.label}
              </Link>
            ))}
          </div>
        </section>
      </div>

      <section className="panel mt-4 space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
              Umsatzvorschläge
            </h3>
            <p className="text-sm text-[var(--muted)]">
              Priorisiert nach Kapazität, Entfernung und Umsatz. Deckungsbeitrag nur
              bei Kostendaten.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Priorität</th>
                <th>Vorschlag</th>
                <th>Umsatz</th>
                <th>DB</th>
                <th>Kapazität</th>
                <th>km</th>
                <th>Grundlage</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {suggestions.slice(0, 12).map((s) => (
                <tr key={s.id}>
                  <td className="font-medium">{s.priorityScore}</td>
                  <td>
                    <div className="font-medium">{s.title}</div>
                    <div className="text-xs text-[var(--muted)]">
                      {s.category} · {s.rationale}
                    </div>
                  </td>
                  <td>
                    {s.estimatedRevenue != null
                      ? formatChf(s.estimatedRevenue)
                      : "–"}
                  </td>
                  <td>
                    {s.contributionMargin != null
                      ? formatChf(s.contributionMargin)
                      : "–"}
                  </td>
                  <td>
                    <StatusBadge
                      tone={
                        s.capacityFit === "gut"
                          ? "ok"
                          : s.capacityFit === "knapp"
                            ? "warn"
                            : "danger"
                      }
                    >
                      {s.capacityFit}
                    </StatusBadge>
                  </td>
                  <td>{s.distanceKm != null ? s.distanceKm : "–"}</td>
                  <td className="max-w-xs text-xs text-[var(--muted)]">
                    {s.basis.join(" · ")}
                  </td>
                  <td>
                    {s.external ? (
                      <a
                        className="btn-secondary whitespace-nowrap"
                        href={s.href}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Link
                      </a>
                    ) : (
                      <Link className="btn-secondary whitespace-nowrap" href={s.href}>
                        Öffnen
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel mt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
              Entwürfe zur Freigabe
            </h3>
            <p className="text-sm text-[var(--muted)]">
              Texte, Umbuchungen, Offerten- und Rechnungsentwürfe – erst nach Freigabe
              wirksam. Kein Live-Versand.
            </p>
          </div>
          <form action={refreshAssistantDraftsAction}>
            <button className="btn-secondary" type="submit">
              Neue Vorschläge erzeugen
            </button>
          </form>
        </div>
        <ul className="space-y-3">
          {drafts.map((d) => {
            let payload: Record<string, unknown> = {};
            try {
              payload = JSON.parse(d.payload_json || "{}");
            } catch {
              payload = {};
            }
            return (
              <li key={d.id} className="rounded-lg border border-[var(--line)] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{d.title}</span>
                  <StatusBadge
                    tone={
                      d.status === "vorgeschlagen"
                        ? "warn"
                        : d.status === "freigegeben" || d.status === "angewendet"
                          ? "ok"
                          : "neutral"
                    }
                  >
                    {d.status}
                  </StatusBadge>
                  <StatusBadge>{d.draft_type}</StatusBadge>
                  <span className="text-xs text-[var(--muted)]">
                    {formatDateTime(d.created_at)}
                  </span>
                </div>
                {d.summary ? <p className="mt-1 text-sm">{d.summary}</p> : null}
                {d.rationale ? (
                  <p className="mt-1 text-xs text-[var(--muted)]">{d.rationale}</p>
                ) : null}
                {typeof payload.body === "string" ? (
                  <pre className="mt-2 whitespace-pre-wrap rounded-md bg-slate-50 p-2 text-xs">
                    {payload.body}
                  </pre>
                ) : null}
                {d.status === "vorgeschlagen" || d.status === "freigegeben" ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {d.status === "vorgeschlagen" ? (
                      <>
                        <form action={reviewAssistantDraftAction}>
                          <input type="hidden" name="draft_id" value={d.id} />
                          <input type="hidden" name="decision" value="freigeben" />
                          <button className="btn-secondary" type="submit">
                            Freigeben
                          </button>
                        </form>
                        <form action={reviewAssistantDraftAction}>
                          <input type="hidden" name="draft_id" value={d.id} />
                          <input type="hidden" name="decision" value="ablehnen" />
                          <button className="btn-secondary" type="submit">
                            Ablehnen
                          </button>
                        </form>
                      </>
                    ) : null}
                    <form action={reviewAssistantDraftAction}>
                      <input type="hidden" name="draft_id" value={d.id} />
                      <input type="hidden" name="decision" value="anwenden" />
                      <button className="btn-primary" type="submit">
                        Freigabe + anwenden
                      </button>
                    </form>
                  </div>
                ) : d.reviewed_by ? (
                  <p className="mt-2 text-xs text-[var(--muted)]">
                    Geprüft von {d.reviewed_by}
                  </p>
                ) : null}
              </li>
            );
          })}
          {drafts.length === 0 ? (
            <li className="text-sm text-[var(--muted)]">Keine Entwürfe.</li>
          ) : null}
        </ul>
      </section>
    </div>
  );
}
