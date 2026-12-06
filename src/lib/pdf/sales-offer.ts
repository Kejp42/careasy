import PDFDocument from "pdfkit";
import { formatChf, formatDate } from "../format";

export async function buildSalesOfferPdf(input: {
  garage: {
    legal_name: string;
    street: string;
    zip: string;
    city: string;
    phone: string | null;
    email: string | null;
  };
  offer: {
    number: string;
    title: string;
    sale_price: number | string;
    vat_rate: number | string;
    vat_total: number | string;
    total: number | string;
    offer_date: string;
    valid_until: string | null;
    notes: string | null;
  };
  vehicle: {
    make: string;
    model: string;
    plate: string | null;
    year: number | null;
  };
  buyer: string;
  publicNotes?: string | null;
}): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: 50 });
  const chunks: Buffer[] = [];
  doc.on("data", (c) => chunks.push(c as Buffer));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const g = input.garage;
  doc.fontSize(16).fillColor("#111").text(g.legal_name);
  doc.fontSize(10).fillColor("#555");
  doc.text(`${g.street}, ${g.zip} ${g.city}`);
  if (g.phone) doc.text(`Tel. ${g.phone}`);
  if (g.email) doc.text(g.email);
  doc.moveDown();
  doc.fillColor("#111").fontSize(18).text("Verkaufsübersicht", { align: "right" });
  doc.fontSize(11).text(`Nr. ${input.offer.number}`, { align: "right" });
  doc.text(`Datum: ${formatDate(input.offer.offer_date)}`, { align: "right" });
  if (input.offer.valid_until) {
    doc.text(`Gültig bis: ${formatDate(input.offer.valid_until)}`, {
      align: "right",
    });
  }
  doc.moveDown();
  doc.fontSize(12).text("Fahrzeug");
  doc.fontSize(11).fillColor("#333");
  doc.text(
    `${input.vehicle.make} ${input.vehicle.model}${
      input.vehicle.year ? ` (${input.vehicle.year})` : ""
    }`,
  );
  doc.text(input.vehicle.plate || "ohne Kennzeichen");
  doc.moveDown();
  doc.fillColor("#111").fontSize(12).text("Käufer");
  doc.fontSize(11).fillColor("#333").text(input.buyer);
  doc.moveDown();
  doc.fillColor("#111").fontSize(12).text("Preis");
  doc.fontSize(11).fillColor("#333");
  doc.text(`Verkaufspreis ${formatChf(input.offer.sale_price)}`);
  doc.text(`MWST ${input.offer.vat_rate}% · ${formatChf(input.offer.vat_total)}`);
  doc.fontSize(13).fillColor("#111").text(`Total ${formatChf(input.offer.total)}`);
  if (input.publicNotes) {
    doc.moveDown();
    doc.fontSize(11).fillColor("#333").text(input.publicNotes);
  }
  if (input.offer.notes) {
    doc.moveDown();
    doc.fontSize(10).fillColor("#555").text(input.offer.notes);
  }
  doc.moveDown();
  doc.fontSize(9).fillColor("#777").text("Interne Kosten und Marge sind nicht Bestandteil dieser Übersicht.");
  doc.end();
  return done;
}
