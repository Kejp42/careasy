import { sql, sqlOne } from "./db";
import type { SessionUser } from "./types";

export async function getGarage(session: SessionUser) {
  const garage = await sqlOne<{
    id: string;
    name: string;
    legal_name: string;
    street: string;
    zip: string;
    city: string;
    country: string;
    phone: string | null;
    email: string | null;
    mwst_number: string | null;
    iban: string;
    bank_name: string | null;
    invoice_prefix: string;
    offer_prefix: string;
    next_invoice_number: number;
    next_offer_number: number;
    default_vat_rate: string;
    sms_mode: string;
    sms_provider: string;
    website: string | null;
    logo_url: string | null;
    opening_hours: string | null;
    short_intro: string | null;
    services_text: string | null;
    signature_mail: string | null;
    signature_sms: string | null;
    payment_terms_days: number;
  }>(
    `select * from garages where id = $1`,
    [session.garageId],
  );
  if (!garage) throw new Error("Garage nicht gefunden.");
  return garage;
}

export async function nextDocumentNumber(
  garageId: string,
  kind: "offer" | "invoice" | "work_order",
): Promise<string> {
  if (kind === "offer") {
    const rows = await sql<{ offer_prefix: string; next_offer_number: number }>(
      `update garages
       set next_offer_number = next_offer_number + 1
       where id = $1
       returning offer_prefix, next_offer_number - 1 as next_offer_number`,
      [garageId],
    );
    const g = rows[0];
    return `${g.offer_prefix}-${String(g.next_offer_number).padStart(4, "0")}`;
  }
  if (kind === "invoice") {
    const rows = await sql<{
      invoice_prefix: string;
      next_invoice_number: number;
    }>(
      `update garages
       set next_invoice_number = next_invoice_number + 1
       where id = $1
       returning invoice_prefix, next_invoice_number - 1 as next_invoice_number`,
      [garageId],
    );
    const g = rows[0];
    return `${g.invoice_prefix}-${String(g.next_invoice_number).padStart(4, "0")}`;
  }
  const count = await sqlOne<{ c: number }>(
    `select count(*)::int as c from work_orders where garage_id = $1`,
    [garageId],
  );
  return `WA-${String((count?.c ?? 0) + 1).padStart(4, "0")}`;
}
