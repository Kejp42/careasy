import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { sql, sqlOne } from "@/lib/db";
import { getGarage } from "@/lib/garage";
import { buildOfferPdf } from "@/lib/pdf/offer";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  }
  const { id } = await context.params;
  const offer = await sqlOne<{
    id: string;
    garage_id: string;
    customer_id: string;
    vehicle_id: string;
    number: string;
    title: string;
    valid_until: string | null;
    notes: string | null;
    subtotal: string;
    vat_total: string;
    total: string;
    created_at: string;
  }>(`select * from offers where id = $1 and garage_id = $2`, [
    id,
    session.garageId,
  ]);
  if (!offer) {
    return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  }

  const garage = await getGarage(session);
  const customer = await sqlOne(
    `select * from customers where id = $1 and garage_id = $2`,
    [offer.customer_id, session.garageId],
  );
  const vehicle = await sqlOne<{ plate: string; make: string; model: string }>(
    `select plate, make, model from vehicles where id = $1 and garage_id = $2`,
    [offer.vehicle_id, session.garageId],
  );
  const items = await sql(
    `select * from offer_items where offer_id = $1 and garage_id = $2 order by position`,
    [id, session.garageId],
  );

  const pdf = await buildOfferPdf({
    garage,
    offer,
    customer: customer as never,
    vehicle: vehicle as never,
    items: items as never,
  });

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="offerte-${offer.number}.pdf"`,
    },
  });
}
