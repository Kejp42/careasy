import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
import { getGarage } from "@/lib/garage";
import { buildInvoicePdf } from "@/lib/pdf/invoice";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }
  const { id } = await context.params;
  const invoice = await sqlOne<{
    id: string;
    garage_id: string;
    work_order_id: string | null;
    customer_id: string;
    number: string;
    issue_date: string;
    due_date: string | null;
    subtotal: string;
    vat_total: string;
    total: string;
    qr_reference: string | null;
    notes: string | null;
    snapshot_iban: string | null;
    snapshot_garage_name: string | null;
    snapshot_garage_address: string | null;
    snapshot_mwst: string | null;
    snapshot_bank_name: string | null;
    snapshot_json: string | null;
    issued_config_frozen: boolean;
  }>(`select * from invoices where id = $1 and garage_id = $2`, [
    id,
    session.garageId,
  ]);
  if (!invoice) {
    return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  }

  const liveGarage = await getGarage(session);
  let garage = {
    legal_name: liveGarage.legal_name,
    street: liveGarage.street,
    zip: liveGarage.zip,
    city: liveGarage.city,
    country: liveGarage.country,
    phone: liveGarage.phone,
    email: liveGarage.email,
    mwst_number: liveGarage.mwst_number,
    iban: liveGarage.iban,
  };

  // Ausgestellte Rechnungen: Original-Snapshot (Text+QR gleiche Daten)
  if (invoice.issued_config_frozen || invoice.snapshot_json) {
    try {
      const snap = JSON.parse(invoice.snapshot_json || "{}") as {
        garage?: Partial<typeof garage>;
        bank?: { iban?: string };
      };
      garage = {
        ...garage,
        legal_name: snap.garage?.legal_name || invoice.snapshot_garage_name || garage.legal_name,
        street: snap.garage?.street || garage.street,
        zip: snap.garage?.zip || garage.zip,
        city: snap.garage?.city || garage.city,
        mwst_number: snap.garage?.mwst_number || invoice.snapshot_mwst || garage.mwst_number,
        phone: snap.garage?.phone ?? garage.phone,
        email: snap.garage?.email ?? garage.email,
        iban: snap.bank?.iban || invoice.snapshot_iban || garage.iban,
      };
    } catch {
      if (invoice.snapshot_iban) garage.iban = invoice.snapshot_iban;
      if (invoice.snapshot_garage_name) garage.legal_name = invoice.snapshot_garage_name;
    }
  }

  const customer = await sqlOne(
    `select * from customers where id = $1 and garage_id = $2`,
    [invoice.customer_id, session.garageId],
  );
  const wo = invoice.work_order_id
    ? await sqlOne<{ title: string }>(
        `select title from work_orders where id = $1 and garage_id = $2`,
        [invoice.work_order_id, session.garageId],
      )
    : null;
  const items = await sql(
    `select * from invoice_items where invoice_id = $1 and garage_id = $2 order by position`,
    [id, session.garageId],
  );

  const pdf = await buildInvoicePdf({
    garage,
    invoice,
    customer: customer as never,
    workOrderTitle: wo?.title || invoice.number,
    items: items as never,
  });

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="rechnung-${invoice.number}.pdf"`,
    },
  });
}
