import { sql } from "./db";

export async function writeAudit(opts: {
  garageId: string;
  actorUserId?: string | null;
  actorName?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
}) {
  await sql(
    `insert into audit_log (
      garage_id, actor_user_id, actor_name, action, entity_type, entity_id, before_json, after_json
    ) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      opts.garageId,
      opts.actorUserId ?? null,
      opts.actorName ?? null,
      opts.action,
      opts.entityType,
      opts.entityId ?? null,
      opts.before != null ? JSON.stringify(opts.before) : null,
      opts.after != null ? JSON.stringify(opts.after) : null,
    ],
  );
}
