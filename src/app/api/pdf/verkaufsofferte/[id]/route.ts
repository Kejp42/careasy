import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { sqlOne } from "@/lib/db";
import { getGarage } from "@/lib/garage";
import { buildSalesOfferPdf } from "@/lib/pdf/sales-offer";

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
    number: string;
    title: string;
    sale_price: string;
    vat_rate: string;
    vat_total: string;
    total: string;
    offer_date: string;
    valid_until: string | null;
    notes: string | null;
    inventory_vehicle_id: string;
    prospect_id: string | null;
  }>(`select * from sales_offers where id = $1 and garage_id = $2`, [
    id,
    session.garageId,
  ]);
  if (!offer) {
    return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  }

  const garage = await getGarage(session);
  const vehicle = await sqlOne<{
    make: string;
    model: string;
    plate: string | null;
    year: number | null;
  }>(
    `select make, model, plate, year from inventory_vehicles
     where id = $1 and garage_id = $2`,
    [offer.inventory_vehicle_id, session.garageId],
  );
  const prospect = offer.prospect_id
    ? await sqlOne<{
        first_name: string | null;
        last_name: string | null;
        company_name: string | null;
      }>(
        `select first_name, last_name, company_name from inventory_prospects
         where id = $1 and garage_id = $2`,
        [offer.prospect_id, session.garageId],
      )
    : null;

  const buyer =
    [prospect?.first_name, prospect?.last_name].filter(Boolean).join(" ") ||
    prospect?.company_name ||
    "Interessent";

  const dossier = await sqlOne<{ public_summary: string | null }>(
    `select public_summary from sales_dossiers
     where inventory_vehicle_id = $1 and garage_id = $2 limit 1`,
    [offer.inventory_vehicle_id, session.garageId],
  ).catch(() => null);

  const pdf = await buildSalesOfferPdf({
    garage,
    offer,
    vehicle: vehicle || { make: "", model: "", plate: null, year: null },
    buyer,
    publicNotes: dossier?.public_summary || null,
  });

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${offer.number}.pdf"`,
    },
  });
}
