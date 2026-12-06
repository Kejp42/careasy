import Link from "next/link";
import { readFile } from "node:fs/promises";
import { PageHeader, Field, StatusBadge } from "@/components/ui";
import {
  confirmImportAction,
  previewImportAction,
} from "@/lib/actions/crm";
import { requireSession } from "@/lib/auth";
import type { ImportPreviewRow } from "@/lib/crm";
import { sqlOne } from "@/lib/db";
import { resolveImportBatchPath } from "@/lib/safe-import-path";
import { AreaTabs, AKQUISE_TABS } from "@/components/AreaTabs";

export default async function CrmImportPage({
  searchParams,
}: {
  searchParams: Promise<{ batch?: string; error?: string }>;
}) {
  const session = await requireSession();
  const params = await searchParams;

  let preview: ImportPreviewRow[] | null = null;
  let batchMeta: {
    id: string;
    filename: string;
    source_default: string | null;
    priority_default: string;
  } | null = null;

  if (params.batch) {
    batchMeta = await sqlOne(
      `select id, filename, source_default, priority_default
       from crm_import_batches where id = $1 and garage_id = $2`,
      [params.batch, session.garageId],
    );
    if (batchMeta) {
      try {
        const raw = await readFile(
          resolveImportBatchPath(String(params.batch)),
          "utf8",
        );
        preview = (JSON.parse(raw) as { preview: ImportPreviewRow[] }).preview;
      } catch {
        preview = null;
      }
    }
  }

  return (
    <div>
      <PageHeader
        title="Excel-Import"
        subtitle="Firmenliste mit Vorschau und Dublettenprüfung"
        actions={
          <Link className="btn-secondary" href="/crm">
            Zurück zum CRM
          </Link>
        }
      />
      <AreaTabs items={AKQUISE_TABS} activeHref="/crm/import" />

      {params.error ? (
        <p className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {params.error}
        </p>
      ) : null}

      {!preview ? (
        <section className="panel max-w-2xl space-y-4">
          <p className="text-sm text-[var(--muted)]">
            Unterstützt .xlsx und .csv. Demo-Datei:{" "}
            <a className="underline" href="/demo/firmenliste-akquise.xlsx">
              firmenliste-akquise.xlsx
            </a>
          </p>
          <form action={previewImportAction} className="space-y-3" encType="multipart/form-data">
            <label className="block text-sm">
              <span className="mb-1 block text-[var(--muted)]">Datei</span>
              <input className="field" type="file" name="file" accept=".xlsx,.xls,.csv" required />
            </label>
            <Field
              label="Standard-Quelle"
              name="source_default"
              defaultValue="Excel-Import"
            />
            <label className="block text-sm">
              <span className="mb-1 block text-[var(--muted)]">Standard-Priorität</span>
              <select className="field" name="priority_default" defaultValue="mittel">
                <option value="hoch">Hoch</option>
                <option value="mittel">Mittel</option>
                <option value="niedrig">Niedrig</option>
              </select>
            </label>
            <button className="btn-primary" type="submit">
              Vorschau laden
            </button>
          </form>
        </section>
      ) : (
        <section className="panel space-y-4">
          <div className="text-sm text-[var(--muted)]">
            Datei {batchMeta?.filename} · {preview.length} Zeilen · Quelle{" "}
            {batchMeta?.source_default} · Priorität {batchMeta?.priority_default}
          </div>
          <form action={confirmImportAction}>
            <input type="hidden" name="batch_id" value={params.batch} />
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Import</th>
                    <th>Firma / Name</th>
                    <th>E-Mail</th>
                    <th>Branche / Bedarf</th>
                    <th>Quelle / Prio</th>
                    <th>Dublette</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((row) => (
                    <tr key={row.rowIndex}>
                      <td>
                        <input
                          type="checkbox"
                          name={`row_${row.rowIndex}`}
                          defaultChecked={row.selected}
                        />
                      </td>
                      <td>
                        {row.company_name ||
                          [row.first_name, row.last_name].filter(Boolean).join(" ") ||
                          "–"}
                      </td>
                      <td>{row.email || "–"}</td>
                      <td>
                        {[row.industry, row.need_hint].filter(Boolean).join(" · ") ||
                          "–"}
                      </td>
                      <td>
                        {row.source || "–"} / {row.priority || "–"}
                      </td>
                      <td>
                        {row.duplicate ? (
                          <StatusBadge tone="warn">{row.duplicateReason}</StatusBadge>
                        ) : (
                          <StatusBadge tone="ok">neu</StatusBadge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button className="btn-primary" type="submit">
                Ausgewählte importieren
              </button>
              <Link className="btn-secondary" href="/crm/import">
                Neue Datei
              </Link>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
