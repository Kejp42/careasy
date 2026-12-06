import Link from "next/link";
import { AreaTabs, FAHRZEUGE_TABS } from "@/components/AreaTabs";
import { PageHeader, StatusBadge, Empty } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatChf } from "@/lib/format";

export default async function AnkaufListPage() {
  const session = await requireSession();
  const rows = await sql<{
    id: string;
    make: string;
    model: string;
    year: number | null;
    asking_price: string | null;
    max_buy_conservative: string | null;
    max_buy_mid: string | null;
    max_buy_optimistic: string | null;
    decision: string;
    status: string;
  }>(
    `select * from purchase_candidates where garage_id=$1 order by updated_at desc`,
    [session.garageId],
  );

  return (
    <div>
      <PageHeader
        title="Ankaufskalkulation"
        subtitle="Potenzielle Ankäufe vor Prüfung · Limits konservativ/mittel/optimistisch"
        actions={
          <Link className="btn-primary" href="/ankauf/neu">
            Neuer Kandidat
          </Link>
        }
      />
      <AreaTabs items={FAHRZEUGE_TABS} activeHref="/ankauf" />
      {rows.length === 0 ? (
        <Empty>Noch keine Ankaufskandidaten.</Empty>
      ) : (
        <div className="overflow-x-auto border-t border-[var(--line)]">
          <table className="table">
            <thead>
              <tr>
                <th>Fahrzeug</th>
                <th>Verlangt</th>
                <th>Max konservativ</th>
                <th>Max mittel</th>
                <th>Max optimistisch</th>
                <th>Entscheid</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link className="font-medium text-[var(--accent)]" href={`/ankauf/${r.id}`}>
                      {r.make} {r.model}
                      {r.year ? ` (${r.year})` : ""}
                    </Link>
                  </td>
                  <td>{formatChf(r.asking_price)}</td>
                  <td>{formatChf(r.max_buy_conservative)}</td>
                  <td>{formatChf(r.max_buy_mid)}</td>
                  <td>{formatChf(r.max_buy_optimistic)}</td>
                  <td>
                    <StatusBadge>{r.decision}</StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
