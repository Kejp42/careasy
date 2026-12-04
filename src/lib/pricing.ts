import { formatChf } from "./format";
import { sql, sqlOne } from "./db";

export type PriceTemplate = {
  code: string;
  name: string;
  description: string | null;
  guideline_price: string | number | null;
  typical_labor_min: number | null;
  typical_parts_cost: string | number | null;
  notes: string | null;
};

export type ComparableCase = {
  id: string;
  template_code: string;
  description: string;
  price: string | number;
  performed_at: string | null;
  make: string | null;
  model: string | null;
  year: number | null;
  scope_note: string | null;
  labor_minutes: number | null;
  labor_cost: string | number | null;
  parts_cost: string | number | null;
  purchase_cost: string | number | null;
  similarity: number;
};

export type PriceSuggestion = {
  mode: "comparable" | "guideline" | "manual";
  min: number | null;
  max: number | null;
  suggested: number | null;
  thinData: boolean;
  rationale: string;
  cases: ComparableCase[];
  template: PriceTemplate | null;
  kiConnected: boolean;
  kiNote: string;
};

const TEMPLATE_LABELS: Record<string, string> = {
  service: "Service",
  radwechsel: "Radwechsel",
  reifenmontage: "Reifenwechsel mit Montage",
  reifenhotel: "Reifenhotel",
  innenreinigung: "Innenreinigung",
};

export function templateLabel(code: string): string {
  return TEMPLATE_LABELS[code] || code;
}

function num(v: string | number | null | undefined): number {
  return Number(v ?? 0);
}

function roundMoney(n: number): number {
  return Math.round(n * 20) / 20; // 0.05 CHF
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function similarityScore(
  c: ComparableCase,
  vehicle: { make?: string | null; model?: string | null; year?: number | null },
): number {
  let score = 1;
  if (
    vehicle.make &&
    c.make &&
    vehicle.make.toLowerCase() === c.make.toLowerCase()
  ) {
    score += 3;
  }
  if (
    vehicle.model &&
    c.model &&
    vehicle.model.toLowerCase() === c.model.toLowerCase()
  ) {
    score += 4;
  }
  if (vehicle.year && c.year) {
    const diff = Math.abs(vehicle.year - c.year);
    if (diff <= 2) score += 2;
    else if (diff <= 5) score += 1;
  }
  return score;
}

export async function getActiveTemplates(garageId: string) {
  return sql<PriceTemplate>(
    `select code, name, description, guideline_price, typical_labor_min,
            typical_parts_cost, notes
     from price_templates
     where garage_id = $1 and active = true
     order by sort_order, name`,
    [garageId],
  );
}

export async function suggestPrice(input: {
  garageId: string;
  templateCode: string;
  vehicle?: { make?: string | null; model?: string | null; year?: number | null };
}): Promise<PriceSuggestion> {
  const template = await sqlOne<PriceTemplate>(
    `select code, name, description, guideline_price, typical_labor_min,
            typical_parts_cost, notes
     from price_templates
     where garage_id = $1 and code = $2 and active = true`,
    [input.garageId, input.templateCode],
  );

  const ai = await sqlOne<{ enabled: boolean }>(
    `select enabled from ai_settings where garage_id = $1`,
    [input.garageId],
  );
  const kiConnected = Boolean(ai?.enabled);
  const kiNote = kiConnected
    ? "Garage-KI verbunden (Preisvorschlag bleibt nachvollziehbar aus Vergleichsfällen)."
    : "KI nicht verbunden – Vorschlag aus Vergleichsfällen / Richtpreis (deterministisch).";

  const rawCases = await sql<ComparableCase>(
    `select id, template_code, description, price, performed_at::text, make, model, year,
            scope_note, labor_minutes, labor_cost, parts_cost, purchase_cost, 0 as similarity
     from price_comparables
     where garage_id = $1 and template_code = $2
     order by performed_at desc nulls last`,
    [input.garageId, input.templateCode],
  );

  const cases = rawCases
    .map((c) => ({
      ...c,
      similarity: similarityScore(c, input.vehicle || {}),
    }))
    .sort((a, b) => b.similarity - a.similarity || num(b.price) - num(a.price));

  const guideline = template?.guideline_price != null
    ? num(template.guideline_price)
    : null;

  if (cases.length >= 3) {
    const prices = cases.map((c) => num(c.price));
    const min = roundMoney(Math.min(...prices));
    const max = roundMoney(Math.max(...prices));
    const suggested = roundMoney(median(prices));
    const top = cases.slice(0, 4);
    const costBits = top
      .filter((c) => num(c.labor_cost) > 0 || num(c.parts_cost) > 0)
      .map(
        (c) =>
          `${c.make || "?"} ${c.model || ""}: Arbeit ${formatChf(c.labor_cost)}${
            num(c.parts_cost) > 0 ? `, Teile ${formatChf(c.parts_cost)}` : ""
          }${num(c.purchase_cost) > 0 ? `, Einkauf ${formatChf(c.purchase_cost)}` : ""}`,
      );
    const rationale = [
      `Für «${template?.name || input.templateCode}» liegen ${cases.length} Vergleichsfälle vor.`,
      `Vorgeschlagene Spanne ${formatChf(min)}–${formatChf(max)} (Median ${formatChf(suggested)}).`,
      input.templateCode === "radwechsel"
        ? "Radwechsel = Kompletträder tauschen (ohne Reifen von der Felge zu montieren)."
        : input.templateCode === "reifenmontage"
          ? "Reifenwechsel mit Montage = Reifen demontieren/montieren/wuchten – nicht identisch mit Radwechsel."
          : null,
      costBits.length
        ? `Kostenhinweise: ${costBits.slice(0, 2).join("; ")}.`
        : null,
      "Finalen Preis setzt die Werkstatt; gespeicherte Offerten ändern sich nicht durch spätere Vorschläge.",
    ]
      .filter(Boolean)
      .join(" ");

    return {
      mode: "comparable",
      min,
      max,
      suggested,
      thinData: false,
      rationale,
      cases: top,
      template,
      kiConnected,
      kiNote,
    };
  }

  if (guideline != null) {
    const thin = cases.length > 0;
    const rationale = [
      cases.length === 0
        ? `Wenige bzw. keine Vergleichsfälle für «${template?.name}» – hinterlegter Richtpreis ${formatChf(guideline)}.`
        : `Nur ${cases.length} Vergleichsfall/Fälle – dünne Datenlage. Richtpreis ${formatChf(guideline)} als Orientierung.`,
      thin
        ? `Vorhandene Fälle: ${cases.map((c) => `${formatChf(c.price)} (${c.make || "?"} ${c.model || ""})`).join(", ")}.`
        : null,
      input.templateCode === "radwechsel"
        ? "Hinweis: Radwechsel ≠ Reifenmontage."
        : input.templateCode === "reifenmontage"
          ? "Hinweis: Reifenmontage ≠ Radwechsel."
          : null,
      "Mitarbeitende setzen den finalen Preis manuell.",
    ]
      .filter(Boolean)
      .join(" ");

    return {
      mode: "guideline",
      min: guideline,
      max: guideline,
      suggested: guideline,
      thinData: true,
      rationale,
      cases,
      template,
      kiConnected,
      kiNote,
    };
  }

  return {
    mode: "manual",
    min: null,
    max: null,
    suggested: null,
    thinData: true,
    rationale:
      "Keine Vergleichsfälle und kein Richtpreis hinterlegt – Preis bitte manuell eingeben.",
    cases,
    template,
    kiConnected,
    kiNote,
  };
}
