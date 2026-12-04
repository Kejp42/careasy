import { mkdir } from "node:fs/promises";
import { join, resolve, sep } from "node:path";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Nur kanonische UUIDs – keine Pfadsegmente. */
export function assertImportBatchId(batchId: string): string {
  const id = batchId.trim();
  if (!UUID_RE.test(id)) {
    throw new Error("Ungültige Import-Batch-ID.");
  }
  return id;
}

export function importsDir(): string {
  return resolve(process.cwd(), "data", "imports");
}

/**
 * Löst den Staging-Pfad für eine Batch-ID auf und stellt sicher,
 * dass er strikt unter data/imports liegt (kein Path-Traversal).
 */
export function resolveImportBatchPath(batchId: string): string {
  const id = assertImportBatchId(batchId);
  const root = importsDir();
  const candidate = resolve(root, `${id}.json`);
  const rootPrefix = root.endsWith(sep) ? root : root + sep;
  if (candidate !== root && !candidate.startsWith(rootPrefix)) {
    throw new Error("Ungültiger Import-Pfad.");
  }
  // Dateiname muss exakt {uuid}.json sein (kein zusätzliches Segment).
  if (candidate !== join(root, `${id}.json`)) {
    throw new Error("Ungültiger Import-Pfad.");
  }
  return candidate;
}

export async function ensureImportsDir(): Promise<string> {
  const dir = importsDir();
  await mkdir(dir, { recursive: true });
  return dir;
}
