import { readdir, readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
let pool: pg.Pool | undefined;
let local: Promise<PGlite> | undefined;

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    pool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    return (await pool.query(text, params)).rows as T[];
  }
  local ??= startLocal().catch((error: unknown) => {
    local = undefined;
    throw error;
  });
  return (await (await local).query<T>(text, params)).rows;
}

export async function sqlOne<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await sql<T>(text, params);
  return rows[0] ?? null;
}

function isSeedFile(name: string): boolean {
  return /seed|demo/i.test(name);
}

async function applySeeds(db: PGlite, done: Set<string>): Promise<void> {
  const files = (await readdir("seeds").catch(() => []))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    const key = `seeds/${file}`;
    if (done.has(key) || done.has(file)) continue;
    await db.exec(await readFile(path.join("seeds", file), "utf8"));
    await db.query(`insert into schema_migrations (name) values ($1)`, [key]);
    done.add(key);
  }
}

async function startLocal(): Promise<PGlite> {
  const dataDir = path.join(process.cwd(), "data", "pglite");
  await mkdir(dataDir, { recursive: true });
  const db = new PGlite(dataDir);
  await db.exec(`
    create table if not exists schema_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    )
  `);
  const done = new Set(
    (
      await db.query<{ name: string }>(`select name from schema_migrations`)
    ).rows.map((r) => r.name),
  );
  // Legacy Phase-1 DBs may already have tables without migration tracking.
  const hasGarages = (
    await db.query<{ exists: boolean }>(
      `select exists (
         select 1 from information_schema.tables where table_name = 'garages'
       ) as exists`,
    )
  ).rows[0]?.exists;
  if (hasGarages && !done.has("001_initial.sql")) {
    await db.query(
      `insert into schema_migrations (name) values ('001_initial.sql'), ('seeds/002_demo.sql'), ('002_seed.sql')
       on conflict do nothing`,
    );
    done.add("001_initial.sql");
    done.add("seeds/002_demo.sql");
    done.add("002_seed.sql");
  }
  const files = (await readdir("migrations").catch(() => []))
    .filter((f) => f.endsWith(".sql") && !isSeedFile(f))
    .sort();
  for (const file of files) {
    if (done.has(file)) continue;
    await db.exec(await readFile(path.join("migrations", file), "utf8"));
    await db.query(`insert into schema_migrations (name) values ($1)`, [file]);
    done.add(file);
  }
  // Demo-Daten nur lokal, nach vollständigem Schema
  await applySeeds(db, done);
  return db;
}

export async function countUsers(): Promise<number> {
  const row = await sqlOne<{ n: number | string }>(
    `select count(*)::int as n from users`,
  );
  return Number(row?.n ?? 0);
}
