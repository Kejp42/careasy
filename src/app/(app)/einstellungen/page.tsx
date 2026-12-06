import Link from "next/link";
import { PageHeader, StatusBadge } from "@/components/ui";
import {
  saveAiSettingsAction,
  testAiConnectionAction,
} from "@/lib/actions/ai";
import { toggleInventoryModuleAction } from "@/lib/actions/inventory";
import {
  updateGarageProfileAction,
  updateNumberSeriesAction,
  upsertAbsenceAction,
  upsertBankAccountAction,
  upsertEmployeeAction,
  upsertMessageTemplateAction,
  upsertPriceTemplateAction,
  upsertResourceAction,
} from "@/lib/actions/settings";
import { AI_PROVIDERS, getAiStatus } from "@/lib/ai";
import { requireSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
import { formatDateTime } from "@/lib/format";

const tabs = [
  { id: "garage", label: "Garage" },
  { id: "bank", label: "Bank" },
  { id: "team", label: "Team/Ressourcen" },
  { id: "katalog", label: "Katalog/Nummern" },
  { id: "texte", label: "Mail/SMS" },
  { id: "ki", label: "KI" },
  { id: "audit", label: "Audit" },
] as const;

export default async function EinstellungenPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; ok?: string; ai?: string; affected?: string }>;
}) {
  const session = await requireSession();
  const params = await searchParams;
  const tab = tabs.some((t) => t.id === params.tab) ? params.tab! : "garage";

  const garage = await sqlOne<Record<string, unknown>>(
    `select * from garages where id=$1`,
    [session.garageId],
  );
  const banks = await sql<Record<string, unknown>>(
    `select * from bank_accounts where garage_id=$1 order by is_default desc, label`,
    [session.garageId],
  );
  const employees = await sql<{
    id: string;
    full_name: string;
    role_title: string | null;
    qualifications: string[];
    work_start: string;
    work_end: string;
    work_days: string;
    active: boolean;
  }>(
    `select id, full_name, role_title, qualifications, work_start::text, work_end::text, work_days, active
     from employees where garage_id=$1 order by full_name`,
    [session.garageId],
  );
  const resources = await sql<{
    id: string;
    name: string;
    resource_type: string;
    active: boolean;
    notes: string | null;
  }>(`select * from resources where garage_id=$1 order by name`, [session.garageId]);
  const series = await sql<{
    id: string;
    code: string;
    label: string;
    prefix: string;
    next_number: number;
  }>(`select * from number_series where garage_id=$1 order by code`, [session.garageId]);
  const templates = await sql<{
    id: string;
    code: string;
    name: string;
    guideline_price: string | null;
    description: string | null;
    notes: string | null;
  }>(
    `select id, code, name, guideline_price::text, description, notes from price_templates
     where garage_id=$1 and active=true order by sort_order, name`,
    [session.garageId],
  );
  const messages = await sql<{
    id: string;
    channel: string;
    code: string;
    name: string;
    subject: string | null;
    body: string;
  }>(
    `select * from message_templates where garage_id=$1 order by channel, name`,
    [session.garageId],
  );
  const audit = await sql<{
    action: string;
    entity_type: string;
    actor_name: string | null;
    created_at: string;
  }>(
    `select action, entity_type, actor_name, created_at::text from audit_log
     where garage_id=$1 order by created_at desc limit 30`,
    [session.garageId],
  );
  const ai = await getAiStatus(session.garageId);
  const modules = await sqlOne<{
    modules_inventory: boolean;
    modules_crm: boolean;
  }>(`select modules_inventory, modules_crm from garages where id=$1`, [
    session.garageId,
  ]);

  const g = garage as Record<string, string | number | null>;

  return (
    <div>
      <PageHeader
        title="Einstellungen"
        subtitle="Zentrale Garage-Config · persistent · serverseitig geprüft · Audit für Bank/Nummern/Berechtigungen"
      />
      {(params.ok || params.ai) && (
        <p className="mb-4 flash">
          Gespeichert.
          {params.affected
            ? ` Betroffene zukünftige Termine: ${params.affected}.`
            : ""}
        </p>
      )}

      <nav className="mb-6 flex flex-wrap gap-1 border-b border-[var(--line)] pb-3">
        {tabs.map((t) => (
          <Link
            key={t.id}
            href={`/einstellungen?tab=${t.id}`}
            className={
              tab === t.id
                ? "rounded-md bg-[var(--soft)] px-3 py-1.5 text-sm font-semibold text-[var(--ink)]"
                : "rounded-md px-3 py-1.5 text-sm text-[var(--muted)] hover:text-[var(--ink)]"
            }
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "garage" ? (
        <form action={updateGarageProfileAction} className="panel grid gap-4 md:grid-cols-2">
          <label className="text-sm">Name<input className="input mt-1" name="name" defaultValue={String(g.name || "")} required /></label>
          <label className="text-sm">Legal Name<input className="input mt-1" name="legal_name" defaultValue={String(g.legal_name || "")} required /></label>
          <label className="text-sm">Strasse<input className="input mt-1" name="street" defaultValue={String(g.street || "")} /></label>
          <label className="text-sm">PLZ<input className="input mt-1" name="zip" defaultValue={String(g.zip || "")} /></label>
          <label className="text-sm">Ort<input className="input mt-1" name="city" defaultValue={String(g.city || "")} /></label>
          <label className="text-sm">UID/MWST<input className="input mt-1" name="mwst_number" defaultValue={String(g.mwst_number || "")} /></label>
          <label className="text-sm">Telefon<input className="input mt-1" name="phone" defaultValue={String(g.phone || "")} /></label>
          <label className="text-sm">E-Mail<input className="input mt-1" name="email" defaultValue={String(g.email || "")} /></label>
          <label className="text-sm">Website<input className="input mt-1" name="website" defaultValue={String(g.website || "")} /></label>
          <label className="text-sm">Logo-URL<input className="input mt-1" name="logo_url" defaultValue={String(g.logo_url || "")} /></label>
          <label className="text-sm md:col-span-2">Öffnungszeiten<textarea className="input mt-1" name="opening_hours" rows={2} defaultValue={String(g.opening_hours || "")} /></label>
          <label className="text-sm md:col-span-2">Kurzvorstellung<textarea className="input mt-1" name="short_intro" rows={2} defaultValue={String(g.short_intro || "")} /></label>
          <label className="text-sm md:col-span-2">Leistungen<textarea className="input mt-1" name="services_text" rows={2} defaultValue={String(g.services_text || "")} /></label>
          <label className="text-sm md:col-span-2">Mail-Signatur<textarea className="input mt-1" name="signature_mail" rows={3} defaultValue={String(g.signature_mail || "")} /></label>
          <label className="text-sm">SMS-Signatur<input className="input mt-1" name="signature_sms" defaultValue={String(g.signature_sms || "")} /></label>
          <label className="text-sm">Zahlungsfrist (Tage)<input className="input mt-1" name="payment_terms_days" type="number" defaultValue={Number(g.payment_terms_days || 30)} /></label>
          <div className="md:col-span-2"><button className="btn-primary" type="submit">Garage speichern</button></div>
          <p className="text-xs text-[var(--muted)] md:col-span-2">
            Neue Nachrichten/Dokumente nutzen diese Werte. Ausgestellte/versendete behalten Snapshots.
          </p>
        </form>
      ) : null}

      {tab === "bank" ? (
        <div className="space-y-4">
          <p className="text-sm text-[var(--muted)]">
            Standardkonto für neue Rechnungen. Entwurf kann anderes freigegebenes Konto wählen.
            Rechnungstext und QR verwenden dieselben Kontodaten (Snapshot bei Ausstellung).
          </p>
          {banks.map((b) => {
            const row = b as Record<string, string | boolean | number | null>;
            return (
              <form key={String(row.id)} action={upsertBankAccountAction} className="panel grid gap-2 md:grid-cols-2">
                <input type="hidden" name="bank_account_id" value={String(row.id)} />
                <label className="text-sm">Label<input className="input mt-1" name="label" defaultValue={String(row.label)} /></label>
                <label className="text-sm">Bank<input className="input mt-1" name="bank_name" defaultValue={String(row.bank_name || "")} /></label>
                <label className="text-sm">IBAN<input className="input mt-1" name="iban" defaultValue={String(row.iban)} /></label>
                <label className="text-sm">QR-IBAN<input className="input mt-1" name="qr_iban" defaultValue={String(row.qr_iban || row.iban)} /></label>
                <label className="text-sm">Referenzart
                  <select className="input mt-1" name="reference_type" defaultValue={String(row.reference_type || "qrr")}>
                    <option value="qrr">QR-Referenz</option>
                    <option value="non">ohne Referenz</option>
                  </select>
                </label>
                <label className="text-sm">Frist (Tage)<input className="input mt-1" name="payment_terms_days" type="number" defaultValue={Number(row.payment_terms_days || 30)} /></label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_default" value="1" defaultChecked={!!row.is_default} /> Standard</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="approved" value="1" defaultChecked={!!row.approved} /> Freigegeben</label>
                <div className="md:col-span-2"><button className="btn-primary" type="submit">Konto speichern</button></div>
              </form>
            );
          })}
          <form action={upsertBankAccountAction} className="panel grid gap-2 md:grid-cols-2">
            <h3 className="text-sm font-semibold uppercase text-[var(--muted)] md:col-span-2">Neues Konto</h3>
            <input className="input" name="label" placeholder="Label" required />
            <input className="input" name="bank_name" placeholder="Bank" />
            <input className="input" name="iban" placeholder="IBAN" required />
            <input className="input" name="qr_iban" placeholder="QR-IBAN" />
            <select className="input" name="reference_type" defaultValue="qrr">
              <option value="qrr">QR-Referenz</option>
              <option value="non">ohne Referenz</option>
            </select>
            <input className="input" name="payment_terms_days" type="number" defaultValue={30} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="approved" value="1" defaultChecked /> Freigegeben</label>
            <button className="btn-secondary" type="submit">Anlegen</button>
          </form>
        </div>
      ) : null}

      {tab === "team" ? (
        <div className="space-y-4">
          <p className="text-sm text-[var(--muted)]">
            Bei Verfügbarkeitsänderung werden betroffene Termine gezählt und im Audit festgehalten.
          </p>
          {employees.map((e) => (
            <form key={e.id} action={upsertEmployeeAction} className="panel grid gap-2 md:grid-cols-3">
              <input type="hidden" name="employee_id" value={e.id} />
              <input className="input" name="full_name" defaultValue={e.full_name} />
              <input className="input" name="role_title" defaultValue={e.role_title || ""} placeholder="Rolle" />
              <input className="input" name="qualifications" defaultValue={(e.qualifications || []).join(",")} placeholder="Qualifikationen kommagetrennt" />
              <input className="input" name="work_start" type="time" defaultValue={String(e.work_start).slice(0, 5)} />
              <input className="input" name="work_end" type="time" defaultValue={String(e.work_end).slice(0, 5)} />
              <input className="input" name="work_days" defaultValue={e.work_days} placeholder="1,2,3,4,5" />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" value="1" defaultChecked={e.active} /> Aktiv</label>
              <button className="btn-secondary" type="submit">Speichern</button>
            </form>
          ))}
          <form action={upsertAbsenceAction} className="panel grid gap-2 md:grid-cols-2">
            <h3 className="text-sm font-semibold uppercase text-[var(--muted)] md:col-span-2">Abwesenheit</h3>
            <select className="input" name="employee_id" required>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{e.full_name}</option>
              ))}
            </select>
            <input className="input" name="reason" placeholder="Grund" />
            <input className="input" name="starts_at" type="datetime-local" required />
            <input className="input" name="ends_at" type="datetime-local" required />
            <button className="btn-secondary md:col-span-2" type="submit">Abwesenheit erfassen</button>
          </form>
          <div className="panel space-y-2">
            <h3 className="text-sm font-semibold uppercase text-[var(--muted)]">Ressourcen</h3>
            {resources.map((r) => (
              <form key={r.id} action={upsertResourceAction} className="grid gap-2 md:grid-cols-4">
                <input type="hidden" name="resource_id" value={r.id} />
                <input className="input" name="name" defaultValue={r.name} />
                <select className="input" name="resource_type" defaultValue={r.resource_type}>
                  <option value="hebebuehne">Hebebühne</option>
                  <option value="reinigungsplatz">Reinigungsplatz</option>
                  <option value="sonstig">Sonstig</option>
                </select>
                <input className="input" name="notes" defaultValue={r.notes || ""} placeholder="Notiz" />
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" value="1" defaultChecked={r.active} /> Aktiv</label>
                <button className="btn-secondary" type="submit">OK</button>
              </form>
            ))}
          </div>
        </div>
      ) : null}

      {tab === "katalog" ? (
        <div className="space-y-4">
          <section className="panel space-y-2">
            <h3 className="text-sm font-semibold uppercase text-[var(--muted)]">Nummernkreise</h3>
            {series.map((s) => (
              <form key={s.id} action={updateNumberSeriesAction} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="series_id" value={s.id} />
                <div className="text-sm w-40">{s.label}</div>
                <input className="input w-24" name="prefix" defaultValue={s.prefix} />
                <input className="input w-28" name="next_number" type="number" defaultValue={s.next_number} />
                <button className="btn-secondary" type="submit">Speichern</button>
              </form>
            ))}
          </section>
          <section className="panel space-y-3">
            <h3 className="text-sm font-semibold uppercase text-[var(--muted)]">Leistungskatalog / Richtpreise</h3>
            {templates.map((t) => (
              <form key={t.id} action={upsertPriceTemplateAction} className="grid gap-2 md:grid-cols-3">
                <input type="hidden" name="template_id" value={t.id} />
                <input type="hidden" name="code" value={t.code} />
                <input className="input" name="name" defaultValue={t.name} />
                <input className="input" name="guideline_price" type="number" step="0.01" defaultValue={t.guideline_price || ""} />
                <input className="input" name="notes" defaultValue={t.notes || ""} placeholder="Notiz" />
                <input className="input md:col-span-2" name="description" defaultValue={t.description || ""} placeholder="Beschreibung" />
                <button className="btn-secondary" type="submit">Speichern</button>
              </form>
            ))}
          </section>
        </div>
      ) : null}

      {tab === "texte" ? (
        <div className="space-y-3">
          {messages.map((m) => (
            <form key={m.id} action={upsertMessageTemplateAction} className="panel grid gap-2">
              <input type="hidden" name="template_id" value={m.id} />
              <input type="hidden" name="channel" value={m.channel} />
              <input type="hidden" name="code" value={m.code} />
              <div className="flex gap-2 text-sm">
                <StatusBadge>{m.channel}</StatusBadge>
                <span className="font-medium">{m.name}</span>
                <span className="text-[var(--muted)]">{m.code}</span>
              </div>
              {m.channel === "mail" ? (
                <input className="input" name="subject" defaultValue={m.subject || ""} placeholder="Betreff" />
              ) : (
                <input type="hidden" name="subject" value="" />
              )}
              <textarea className="input" name="body" rows={4} defaultValue={m.body} />
              <input type="hidden" name="name" value={m.name} />
              <div className="flex gap-2">
                <button className="btn-secondary" type="submit">Speichern</button>
                <details className="text-sm">
                  <summary className="cursor-pointer text-[var(--muted)]">Vorschau</summary>
                  <pre className="mt-2 whitespace-pre-wrap border border-[var(--line)] bg-[var(--soft)] p-2 text-xs">
                    {(m.subject ? `Betreff: ${m.subject}\n\n` : "") + m.body}
                  </pre>
                </details>
              </div>
            </form>
          ))}
        </div>
      ) : null}

      {tab === "ki" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone={modules?.modules_crm ? "ok" : "neutral"}>CRM</StatusBadge>
            <StatusBadge tone={modules?.modules_inventory ? "ok" : "neutral"}>Bestand</StatusBadge>
            <StatusBadge tone={ai.connected ? "ok" : "warn"}>
              KI {ai.connected ? "verbunden" : "nicht verbunden"}
            </StatusBadge>
          </div>
          <form action={toggleInventoryModuleAction}>
            <input type="hidden" name="enabled" value={modules?.modules_inventory ? "0" : "1"} />
            <button className="btn-secondary" type="submit">
              {modules?.modules_inventory ? "Bestand deaktivieren" : "Bestand aktivieren"}
            </button>
          </form>
          <p className="flash-warn">{ai.banner}</p>
          <form action={saveAiSettingsAction} className="panel grid gap-3 md:grid-cols-2">
            <select className="input" name="enabled" defaultValue={ai.enabled ? "1" : "0"}>
              <option value="0">Deaktiviert</option>
              <option value="1">Aktiviert</option>
            </select>
            <select className="input" name="provider" defaultValue={ai.provider}>
              {AI_PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
            <input className="input" name="model" defaultValue={ai.model} />
            <input className="input" name="monthly_limit" type="number" step="0.01" defaultValue={ai.monthlyLimit ?? 50} />
            <input className="input md:col-span-2" name="api_key" type="password" placeholder={ai.hasKey ? `Hinterlegt ${ai.keyHint}` : "API-Schlüssel"} />
            <button className="btn-primary" type="submit">KI speichern</button>
          </form>
          <form action={testAiConnectionAction}>
            <button className="btn-secondary" type="submit">Verbindung testen</button>
          </form>
        </div>
      ) : null}

      {tab === "audit" ? (
        <section className="panel">
          <h3 className="mb-3 text-sm font-semibold uppercase text-[var(--muted)]">
            Audit-Log (Bank, Nummern, Berechtigungen, Team)
          </h3>
          <ul className="space-y-2 text-sm">
            {audit.map((a, i) => (
              <li key={i} className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-2">
                <span className="text-[var(--muted)]">{formatDateTime(a.created_at)}</span>
                <span>{a.actor_name || "–"}</span>
                <StatusBadge>{a.action}</StatusBadge>
                <span>{a.entity_type}</span>
              </li>
            ))}
            {audit.length === 0 ? <li className="text-[var(--muted)]">Noch keine Einträge.</li> : null}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
