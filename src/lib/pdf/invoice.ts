import PDFDocument from "pdfkit";
import { SwissQRBill } from "swissqrbill/pdf";
import { formatChf, formatDate, customerDisplayName } from "../format";

type InvoicePdfInput = {
  garage: {
    legal_name: string;
    street: string;
    zip: string;
    city: string;
    country: string;
    phone: string | null;
    email: string | null;
    mwst_number: string | null;
    iban: string;
  };
  invoice: {
    number: string;
    issue_date: string;
    due_date: string | null;
    subtotal: number | string;
    vat_total: number | string;
    total: number | string;
    qr_reference: string | null;
    notes: string | null;
  };
  customer: {
    customer_type: string;
    company_name: string | null;
    first_name: string | null;
    last_name: string | null;
    street: string | null;
    zip: string | null;
    city: string | null;
    country: string;
  };
  workOrderTitle: string;
  items: Array<{
    description: string;
    quantity: number | string;
    unit: string;
    unit_price: number | string;
    vat_rate: number | string;
    line_total: number | string;
  }>;
};

function splitStreet(street: string | null | undefined): {
  address: string;
  buildingNumber: string;
} {
  const s = (street || "Adresse").trim();
  const m = s.match(/^(.*\D)\s+(\d+\w*)$/);
  if (m) return { address: m[1].trim(), buildingNumber: m[2] };
  return { address: s, buildingNumber: "" };
}

export async function buildInvoicePdf(input: InvoicePdfInput): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: 50 });
  const chunks: Buffer[] = [];
  doc.on("data", (c) => chunks.push(c as Buffer));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const g = input.garage;
  doc.fontSize(16).text(g.legal_name);
  doc.fontSize(10).fillColor("#444");
  doc.text(`${g.street}, ${g.zip} ${g.city}`);
  if (g.phone) doc.text(`Tel. ${g.phone}`);
  if (g.email) doc.text(g.email);
  if (g.mwst_number) doc.text(g.mwst_number);

  doc.moveDown();
  doc.fillColor("#111").fontSize(18).text("Rechnung", { align: "right" });
  doc.fontSize(11).text(`Nr. ${input.invoice.number}`, { align: "right" });
  doc.text(`Datum: ${formatDate(input.invoice.issue_date)}`, { align: "right" });
  if (input.invoice.due_date) {
    doc.text(`Fällig: ${formatDate(input.invoice.due_date)}`, { align: "right" });
  }

  doc.moveDown();
  doc.fontSize(11).text("Rechnungsempfänger");
  doc.fontSize(10).fillColor("#333");
  doc.text(customerDisplayName(input.customer));
  if (input.customer.street) doc.text(input.customer.street);
  if (input.customer.zip || input.customer.city) {
    doc.text(`${input.customer.zip ?? ""} ${input.customer.city ?? ""}`.trim());
  }
  doc.moveDown();
  doc.fillColor("#111").text(`Auftrag: ${input.workOrderTitle}`);
  doc.moveDown();

  for (const item of input.items) {
    doc.fontSize(10).text(
      `${Number(item.quantity)} ${item.unit}  ${item.description}`,
      { continued: true },
    );
    doc.text(formatChf(item.line_total), { align: "right" });
    doc.fillColor("#666").text(`à ${formatChf(item.unit_price)} · MWST ${item.vat_rate}%`);
    doc.fillColor("#111");
    doc.moveDown(0.35);
  }

  doc.moveDown();
  doc.text(`Zwischentotal: ${formatChf(input.invoice.subtotal)}`, {
    align: "right",
  });
  doc.text(`MWST: ${formatChf(input.invoice.vat_total)}`, { align: "right" });
  doc.fontSize(12).text(`Total CHF: ${formatChf(input.invoice.total)}`, {
    align: "right",
  });
  if (input.invoice.notes) {
    doc.moveDown();
    doc.fontSize(10).fillColor("#444").text(input.invoice.notes);
  }

  const creditorStreet = splitStreet(g.street);
  const debtorStreet = splitStreet(input.customer.street);
  const amount = Math.round(Number(input.invoice.total) * 100) / 100;

  const bill = new SwissQRBill({
    currency: "CHF",
    amount,
    reference: input.invoice.qr_reference ?? undefined,
    creditor: {
      account: g.iban.replace(/\s/g, ""),
      name: g.legal_name.slice(0, 70),
      address: creditorStreet.address,
      buildingNumber: creditorStreet.buildingNumber || undefined,
      zip: Number(g.zip) || g.zip,
      city: g.city,
      country: "CH",
    },
    debtor: {
      name: customerDisplayName(input.customer).slice(0, 70),
      address: debtorStreet.address,
      buildingNumber: debtorStreet.buildingNumber || undefined,
      zip: Number(input.customer.zip) || input.customer.zip || 0,
      city: input.customer.city || g.city,
      country: "CH",
    },
  });

  bill.attachTo(doc);
  doc.end();
  return done;
}
