import Link from "next/link";
import { PageHeader, StatusBadge, Empty } from "@/components/ui";
import { assignCheckinAction } from "@/lib/actions/checkin";
import { requireSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
import { customerDisplayName, formatDateTime } from "@/lib/format";
import { AreaTabs, WERKSTATT_TABS } from "@/components/AreaTabs";

export default async function AnmeldungenPage() {
  const session = await requireSession();
  const token = await sqlOne<{ token: string }>(
    `select token from checkin_tokens
     where garage_id=$1 and kind='reception' and active=true
     order by created_at limit 1`,
    [session.garageId],
  );
  const rows = await sql<{
    id: string;
    first_name: string | null;
    last_name: string | null;
    phone: string | null;
    email: string | null;
    plate: string | null;
    visit_reason: string | null;
    status: string;
    duplicate_of_customer_id: string | null;
    duplicate_note: string | null;
    created_at: string;
  }>(
    `select * from checkins where garage_id=$1 order by created_at desc limit 50`,
    [session.garageId],
  );

  const dupCustomers = await sql<{
    id: string;
    customer_type: string;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
    phone: string | null;
    email: string | null;
  }>(`select id, customer_type, company_name, first_name, last_name, phone, email
      from customers where garage_id=$1`, [session.garageId]);
  const byId = Object.fromEntries(dupCustomers.map((c) => [c.id, c]));

  return (
    <div>
      <PageHeader
        title="Neue Anmeldungen"
        subtitle="QR-Empfang · Dubletten manuell zuordnen (kein Auto-Merge bei gemeinsamer Tel)"
        actions={
          token ? (
            <a className="btn-secondary" href={`/checkin/${token.token}`} target="_blank" rel="noreferrer">
              Öffentliches Formular
            </a>
          ) : null
        }
      />
      <AreaTabs items={WERKSTATT_TABS} activeHref="/anmeldungen" />
      {token ? (
        <p className="mb-4 rounded-lg bg-slate-50 px-3 py-2 text-sm">
          Empfangs-QR-Link:{" "}
          <code className="text-xs">/checkin/{token.token}</code>
          {" · "}
          Druckbar als URL auf Empfangsterminal.
        </p>
      ) : null}

      {rows.length === 0 ? (
        <Empty>Keine Anmeldungen.</Empty>
      ) : (
        <ul className="space-y-4">
          {rows.map((r) => {
            const dup = r.duplicate_of_customer_id
              ? byId[r.duplicate_of_customer_id]
              : null;
            return (
              <li key={r.id} className="panel space-y-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">
                    {[r.first_name, r.last_name].filter(Boolean).join(" ") || "Ohne Name"}
                  </span>
                  <StatusBadge
                    tone={
                      r.status === "neu"
                        ? "warn"
                        : r.status === "zugeordnet"
                          ? "ok"
                          : "neutral"
                    }
                  >
                    {r.status}
                  </StatusBadge>
                  <span className="text-xs text-[var(--muted)]">
                    {formatDateTime(r.created_at)}
                  </span>
                </div>
                <div className="text-[var(--muted)]">
                  {[r.phone, r.email, r.plate, r.visit_reason].filter(Boolean).join(" · ")}
                </div>
                {r.duplicate_note ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-950">
                    <div className="font-medium">Dublette</div>
                    <p>{r.duplicate_note}</p>
                    {dup ? (
                      <div className="mt-2 grid gap-2 md:grid-cols-2">
                        <div>
                          <div className="text-xs uppercase text-[var(--muted)]">Anmeldung</div>
                          <div>Tel {r.phone || "–"}</div>
                          <div>Mail {r.email || "–"}</div>
                        </div>
                        <div>
                          <div className="text-xs uppercase text-[var(--muted)]">Bestehend</div>
                          <div>{customerDisplayName(dup)}</div>
                          <div>Tel {dup.phone || "–"}</div>
                          <div>Mail {dup.email || "–"}</div>
                          <Link className="text-[var(--accent)]" href={`/kunden/${dup.id}`}>
                            Akte öffnen
                          </Link>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {r.status === "neu" ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {r.duplicate_of_customer_id ? (
                      <>
                        <form action={assignCheckinAction}>
                          <input type="hidden" name="checkin_id" value={r.id} />
                          <input type="hidden" name="mode" value="merge_email" />
                          <input
                            type="hidden"
                            name="customer_id"
                            value={r.duplicate_of_customer_id}
                          />
                          <button className="btn-primary" type="submit">
                            Zuordnen + E-Mail ergänzen
                          </button>
                        </form>
                        <form action={assignCheckinAction}>
                          <input type="hidden" name="checkin_id" value={r.id} />
                          <input type="hidden" name="mode" value="existing" />
                          <input
                            type="hidden"
                            name="customer_id"
                            value={r.duplicate_of_customer_id}
                          />
                          <button className="btn-secondary" type="submit">
                            Nur zuordnen
                          </button>
                        </form>
                      </>
                    ) : null}
                    <form action={assignCheckinAction}>
                      <input type="hidden" name="checkin_id" value={r.id} />
                      <input type="hidden" name="mode" value="new_contact" />
                      <button className="btn-secondary" type="submit">
                        Separater Kontakt
                      </button>
                    </form>
                    <form action={assignCheckinAction}>
                      <input type="hidden" name="checkin_id" value={r.id} />
                      <input type="hidden" name="mode" value="reject" />
                      <button className="btn-secondary" type="submit">
                        Ablehnen
                      </button>
                    </form>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
