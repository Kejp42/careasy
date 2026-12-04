import { decryptSecret } from "./crypto";
import { sql, sqlOne } from "./db";

export type AiProviderId = "xai" | "openai" | "anthropic" | "custom";

export const AI_PROVIDERS: Array<{
  id: AiProviderId;
  label: string;
  defaultModel: string;
  testUrl: string | null;
}> = [
  {
    id: "xai",
    label: "xAI (Grok)",
    defaultModel: "grok-2-latest",
    testUrl: "https://api.x.ai/v1/models",
  },
  {
    id: "openai",
    label: "OpenAI (vorbereitet)",
    defaultModel: "gpt-4o-mini",
    testUrl: "https://api.openai.com/v1/models",
  },
  {
    id: "anthropic",
    label: "Anthropic (vorbereitet)",
    defaultModel: "claude-3-5-sonnet-latest",
    testUrl: null,
  },
  {
    id: "custom",
    label: "Eigener Endpunkt (offen)",
    defaultModel: "custom-model",
    testUrl: null,
  },
];

export type AiStatus = {
  enabled: boolean;
  connected: boolean;
  provider: string;
  model: string;
  hasKey: boolean;
  keyHint: string | null;
  monthlyLimit: number | null;
  usageCount: number;
  usageCostChf: number;
  usageMonth: string | null;
  lastTestOk: boolean | null;
  lastTestMessage: string | null;
  lastTestAt: string | null;
  banner: string;
};

function currentMonth(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export async function getAiStatus(garageId: string): Promise<AiStatus> {
  const row = await sqlOne<{
    enabled: boolean;
    provider: string;
    model: string;
    api_key_ciphertext: string | null;
    api_key_hint: string | null;
    monthly_limit: string | null;
    usage_count: number;
    usage_cost_chf: string;
    usage_month: string | null;
    last_test_ok: boolean | null;
    last_test_message: string | null;
    last_test_at: string | null;
  }>(`select * from ai_settings where garage_id = $1`, [garageId]);

  const enabled = !!row?.enabled;
  const hasKey = !!row?.api_key_ciphertext;
  const connected = enabled && hasKey;
  const banner = connected
    ? `KI verbunden (${row?.provider ?? "xai"} / ${row?.model ?? "–"})`
    : "KI nicht verbunden – lokale Werkstattlogik aktiv (deterministisch, kein Live-API-Zwang)";

  return {
    enabled,
    connected,
    provider: row?.provider ?? "xai",
    model: row?.model ?? "grok-2-latest",
    hasKey,
    keyHint: row?.api_key_hint ?? null,
    monthlyLimit: row?.monthly_limit != null ? Number(row.monthly_limit) : null,
    usageCount: row?.usage_count ?? 0,
    usageCostChf: Number(row?.usage_cost_chf ?? 0),
    usageMonth: row?.usage_month ?? null,
    lastTestOk: row?.last_test_ok ?? null,
    lastTestMessage: row?.last_test_message ?? null,
    lastTestAt: row?.last_test_at ?? null,
    banner,
  };
}

export async function recordAiUsage(opts: {
  garageId: string;
  provider: string;
  model?: string;
  action: string;
  tokensIn?: number;
  tokensOut?: number;
  costChf?: number;
  ok?: boolean;
  detail?: string;
}) {
  const month = currentMonth();
  await sql(
    `insert into ai_usage_log (
      garage_id, provider, model, action, tokens_in, tokens_out, cost_chf, ok, detail
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      opts.garageId,
      opts.provider,
      opts.model ?? null,
      opts.action,
      opts.tokensIn ?? null,
      opts.tokensOut ?? null,
      opts.costChf ?? 0,
      opts.ok !== false,
      opts.detail ?? null,
    ],
  );

  const settings = await sqlOne<{
    usage_month: string | null;
    usage_count: number;
    usage_cost_chf: string;
  }>(`select usage_month, usage_count, usage_cost_chf from ai_settings where garage_id = $1`, [
    opts.garageId,
  ]);

  const reset = settings?.usage_month !== month;
  await sql(
    `update ai_settings set
       usage_month = $2,
       usage_count = $3,
       usage_cost_chf = $4,
       updated_at = now()
     where garage_id = $1`,
    [
      opts.garageId,
      month,
      reset ? 1 : (settings?.usage_count ?? 0) + 1,
      reset
        ? opts.costChf ?? 0
        : Number(settings?.usage_cost_chf ?? 0) + (opts.costChf ?? 0),
    ],
  );
}

export async function withinAiLimit(garageId: string): Promise<{
  ok: boolean;
  reason?: string;
}> {
  const s = await getAiStatus(garageId);
  if (s.monthlyLimit == null) return { ok: true };
  if (s.usageCostChf >= s.monthlyLimit) {
    return {
      ok: false,
      reason: `Monatslimit CHF ${s.monthlyLimit.toFixed(2)} erreicht.`,
    };
  }
  return { ok: true };
}

/** Verbindungstest – ohne Key kein Live-Call; mit Key optionaler Provider-Ping. */
export async function testAiConnection(garageId: string): Promise<{
  ok: boolean;
  message: string;
}> {
  const row = await sqlOne<{
    enabled: boolean;
    provider: string;
    model: string;
    api_key_ciphertext: string | null;
  }>(`select * from ai_settings where garage_id = $1`, [garageId]);

  if (!row?.api_key_ciphertext) {
    const message =
      "Kein API-Schlüssel hinterlegt. Speichern Sie einen Schlüssel (wird verschlüsselt) und testen Sie erneut.";
    await sql(
      `update ai_settings set last_test_at = now(), last_test_ok = false, last_test_message = $2 where garage_id = $1`,
      [garageId, message],
    );
    await recordAiUsage({
      garageId,
      provider: row?.provider ?? "xai",
      model: row?.model,
      action: "connection_test",
      ok: false,
      detail: message,
    });
    return { ok: false, message };
  }

  const providerMeta = AI_PROVIDERS.find((p) => p.id === row.provider);
  if (!providerMeta?.testUrl) {
    const message = `Anbieter «${row.provider}» ist vorbereitet, hat aber noch keinen automatischen Verbindungstest. Schlüssel ist verschlüsselt hinterlegt.`;
    await sql(
      `update ai_settings set last_test_at = now(), last_test_ok = true, last_test_message = $2 where garage_id = $1`,
      [garageId, message],
    );
    await recordAiUsage({
      garageId,
      provider: row.provider,
      model: row.model,
      action: "connection_test",
      ok: true,
      detail: message,
    });
    return { ok: true, message };
  }

  let apiKey: string;
  try {
    apiKey = decryptSecret(row.api_key_ciphertext);
  } catch {
    const message = "API-Schlüssel konnte nicht entschlüsselt werden.";
    await sql(
      `update ai_settings set last_test_at = now(), last_test_ok = false, last_test_message = $2 where garage_id = $1`,
      [garageId, message],
    );
    return { ok: false, message };
  }

  try {
    const res = await fetch(providerMeta.testUrl, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(8000),
    });
    const ok = res.ok || res.status === 401 || res.status === 403;
    // 401/403 = Endpoint erreichbar, Key ungültig – klar melden
    const message = res.ok
      ? `Verbindung zu ${providerMeta.label} ok (Modell ${row.model}).`
      : res.status === 401 || res.status === 403
        ? `Anbieter erreichbar, API-Schlüssel ungültig oder ohne Rechte (HTTP ${res.status}).`
        : `Anbieter antwortete mit HTTP ${res.status}.`;
    await sql(
      `update ai_settings set last_test_at = now(), last_test_ok = $2, last_test_message = $3 where garage_id = $1`,
      [garageId, res.ok, message],
    );
    await recordAiUsage({
      garageId,
      provider: row.provider,
      model: row.model,
      action: "connection_test",
      ok: res.ok,
      detail: message,
    });
    return { ok: res.ok, message };
  } catch (e) {
    const message = `Verbindungstest fehlgeschlagen: ${e instanceof Error ? e.message : "Netzwerkfehler"}`;
    await sql(
      `update ai_settings set last_test_at = now(), last_test_ok = false, last_test_message = $2 where garage_id = $1`,
      [garageId, message],
    );
    await recordAiUsage({
      garageId,
      provider: row.provider,
      model: row.model,
      action: "connection_test",
      ok: false,
      detail: message,
    });
    return { ok: false, message };
  }
}
