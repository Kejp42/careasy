export const LEAD_STATUS_LABELS: Record<string, string> = {
  neu: "Nicht kontaktiert",
  entwurf: "Entwurf bereit",
  gesendet: "Kontaktiert",
  antwort_offen: "Antwort offen",
  rueckfrage: "Nachfassen",
  interesse: "Antwort erhalten",
  absage: "Absage",
  zusage: "Zusage",
  geschlossen: "Geschlossen",
};

/** CTA-Text für Heute / Listen / Detail */
export function akquiseActionLabel(status: string): string {
  switch (status) {
    case "neu":
      return "E-Mail vorbereiten";
    case "entwurf":
      return "Entwurf öffnen";
    case "gesendet":
    case "antwort_offen":
      return "Nachfassen";
    case "interesse":
      return "Antwort vorbereiten";
    case "rueckfrage":
      return "Rückfrage klären";
    case "zusage":
      return "Als Kunde übernehmen";
    default:
      return LEAD_STATUS_LABELS[status] || "Öffnen";
  }
}

/** Kurzer KI-/Regelhinweis neben der Hauptaktion */
export function akquiseSuggestion(opts: {
  status: string;
  industry?: string | null;
  needHint?: string | null;
  city?: string | null;
  distanceKm?: number | null;
  followUpAt?: string | null;
}): { title: string; reason: string } | null {
  const near =
    opts.distanceKm != null && opts.distanceKm <= 5
      ? ` Nur ${String(opts.distanceKm).replace(".", ",")} km entfernt.`
      : "";
  if (opts.status === "neu") {
    return {
      title: "Vorschlag",
      reason: `Erstkontakt mit Fokus auf ${opts.needHint || "Service"}${
        opts.industry ? ` (${opts.industry})` : ""
      }.${near}`,
    };
  }
  if (opts.status === "antwort_offen" || opts.status === "gesendet") {
    return {
      title: "Vorschlag",
      reason: opts.followUpAt
        ? "Wiedervorlage fällig – kurz nachfassen und Termin anbieten."
        : "Noch keine Antwort – freundlich nachfassen.",
    };
  }
  if (opts.status === "interesse" || opts.status === "rueckfrage") {
    return {
      title: "Vorschlag",
      reason: "Antwort liegt vor – Offerte wählen oder Rückfrage klären.",
    };
  }
  return null;
}

export function parseGarageServices(servicesText?: string | null): string[] {
  if (!servicesText?.trim()) {
    return [
      "Service und Unterhalt",
      "Radwechsel",
      "Reifenmontage",
      "Reifenhotel",
      "Innenreinigung",
    ];
  }
  return servicesText
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const PRIORITY_LABELS: Record<string, string> = {
  hoch: "Hoch",
  mittel: "Mittel",
  niedrig: "Niedrig",
};

export type ImportRow = {
  company_name?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  industry?: string;
  need_hint?: string;
  source?: string;
  priority?: string;
  city?: string;
  street?: string;
  zip?: string;
  contact_role?: string;
};

export type ImportPreviewRow = ImportRow & {
  rowIndex: number;
  duplicate: boolean;
  duplicateReason?: string;
  selected: boolean;
};

export function leadDisplayName(lead: {
  lead_type?: string;
  company_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
}): string {
  if (lead.lead_type === "firma" && lead.company_name) return lead.company_name;
  const name = [lead.first_name, lead.last_name].filter(Boolean).join(" ");
  return name || lead.company_name || "Ohne Name";
}

export function normalizeEmail(email?: string | null): string {
  return (email || "").trim().toLowerCase();
}

export function mapExcelRow(raw: Record<string, unknown>): ImportRow {
  const get = (...keys: string[]) => {
    for (const key of keys) {
      const hit = Object.entries(raw).find(
        ([k]) => k.trim().toLowerCase() === key.toLowerCase(),
      );
      if (hit && hit[1] != null && String(hit[1]).trim() !== "") {
        return String(hit[1]).trim();
      }
    }
    return undefined;
  };
  const company = get("firma", "company", "company_name", "unternehmen");
  return {
    company_name: company,
    first_name: get("vorname", "first_name", "firstname"),
    last_name: get("nachname", "name", "last_name", "lastname"),
    email: get("email", "e-mail", "mail"),
    phone: get("telefon", "phone", "tel", "mobile"),
    industry: get("branche", "industry"),
    need_hint: get("bedarf", "need", "need_hint", "interesse"),
    source: get("quelle", "source"),
    priority: (get("prioritaet", "priorität", "priority") || "mittel").toLowerCase(),
    city: get("ort", "city", "stadt"),
    street: get("strasse", "straße", "street", "adresse"),
    zip: get("plz", "zip"),
    contact_role: get("funktion", "rolle", "role", "contact_role"),
  };
}

export function buildAcquisitionMail(input: {
  garageName: string;
  leadName: string;
  contactFirst?: string | null;
  contactLast?: string | null;
  industry?: string | null;
  needHint?: string | null;
}): { subject: string; body: string } {
  const greetingName =
    [input.contactFirst, input.contactLast].filter(Boolean).join(" ") ||
    input.leadName;
  const need = input.needHint || "Service und Unterhalt";
  const industryLine = input.industry
    ? `Als Betrieb in der Branche ${input.industry} `
    : "";
  return {
    subject: `Partnerschaft Werkstatt – ${input.leadName}`,
    body: `Guten Tag ${greetingName}

${industryLine}möchten wir Ihnen die ${input.garageName} als Partner für ${need} vorstellen.

Gerne klären wir unverbindlich Ihren Bedarf und passende Terminfenster.

Freundliche Grüsse
${input.garageName}
(Testmodus – kein Live-Versand)`,
  };
}
