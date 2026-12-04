import PDFDocument from "pdfkit";
import { formatChf, formatDate, customerDisplayName } from "../format";

type OfferPdfInput = {
  garage: {
    legal_name: string;
    street: string;
    zip: string;
    city: string;
    phone: string | null;
    email: string | null;
    mwst_number: string | null;
  };
  offer: {
    number: string;
    title: string;
    valid_until: string | null;
    notes: string | null;
    subtotal: number | string;
    vat_total: number | string;
    total: number | string;
    created_at: string;
  };
  customer: {
    customer_type: string;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
    street: string | null;
    zip: string | null;
    city: string | null;
  };
  vehicle: { plate: string; make: string; model: string };
  items: Array<{
    description: string;
    quantity: number | string;
    unit: string;
    unit_price: number | string;
    vat_rate: number | string;
    line_total: number | string;
  }>;
};

export async function buildOfferPdf(input: OfferPdfInput): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: 50 });
  const chunks: Buffer[] = [];
  doc.on("data", (c) => chunks.push(c as Buffer));

  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const g = input.garage;
  doc.fontSize(16).text(g.legal_name, { continued: false });
  doc.fontSize(10).fillColor("#444");
  doc.text(`${g.street}, ${g.zip} ${g.city}`);
  if (g.phone) doc.text(`Tel. ${g.phone}`);
  if (g.email) doc.text(g.email);
  if (g.mwst_number) doc.text(g.mwst_number);
  doc.moveDown();
  doc.fillColor("#111").fontSize(18).text("Serviceofferte", { align: "right" });
  doc.fontSize(11).text(`Nr. ${input.offer.number}`, { align: "right" });
  doc.text(`Datum: ${formatDate(input.offer.created_at)}`, { align: "right" });
  if (input.offer.valid_until) {
    doc.text(`Gültig bis: ${formatDate(input.offer.valid_until)}`, {
      align: "right",
    });
  }
  doc.moveDown();
  doc.fontSize(11).text("Kunde");
  doc.fontSize(10).fillColor("#333");
  doc.text(customerDisplayName(input.customer));
  if (input.customer.street) doc.text(input.customer.street);
  if (input.customer.zip || input.customer.city) {
    doc.text(`${input.customer.zip ?? ""} ${input.customer.city ?? ""}`.trim());
  }
  doc.moveDown();
  doc.fillColor("#111").text(
    `Fahrzeug: ${input.vehicle.plate} · ${input.vehicle.make} ${input.vehicle.model}`,
  );
  doc.text(`Betreff: ${input.offer.title}`);
  doc.moveDown();

  doc.fontSize(10);
  for (const item of input.items) {
    doc.text(
      `${Number(item.quantity)} ${item.unit}  ${item.description}`,
      { continued: true },
    );
    doc.text(formatChf(item.line_total), { align: "right" });
    doc.fillColor("#666").text(`à ${formatChf(item.unit_price)} · MWST ${item.vat_rate}%`);
    doc.fillColor("#111");
    doc.moveDown(0.4);
  }

  doc.moveDown();
  doc.text(`Zwischentotal: ${formatChf(input.offer.subtotal)}`, {
    align: "right",
  });
  doc.text(`MWST: ${formatChf(input.offer.vat_total)}`, { align: "right" });
  doc.fontSize(12).text(`Total CHF: ${formatChf(input.offer.total)}`, {
    align: "right",
  });
  if (input.offer.notes) {
    doc.moveDown();
    doc.fontSize(10).fillColor("#444").text(`Bemerkungen: ${input.offer.notes}`);
  }
  doc.moveDown(2);
  doc.fillColor("#111").text("Freundliche Grüsse");
  doc.text(g.legal_name);

  doc.end();
  return done;
}
