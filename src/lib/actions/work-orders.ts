"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "../auth";
import { sql, sqlOne } from "../db";
import { getGarage, nextDocumentNumber } from "../garage";
import { buildQrReference } from "../qr-reference";
import { logTestSms, previewPickupSms } from "../sms";
import type { WorkOrderStatus } from "../types";

function money(n: number) {
  return Math.round(n * 100) / 100;
}

export async function updateWorkOrderStatusAction(formData: FormData) {
  const session = await requireSession();
  const id = String(formData.get("work_order_id"));
  const status = String(formData.get("status")) as WorkOrderStatus;

  const patch: string[] = ["status = $3"];
  const params: unknown[] = [id, session.garageId, status];
  if (status === "abholbereit") {
    patch.push("ready_at = now()");
  }
  if (status === "abgeholt") {
    patch.push("completed_at = now()");
    patch.push(`invoice_status = case when invoice_status = 'keine' then 'offen' else invoice_status end`);
  }

  await sql(
    `update work_orders set ${patch.join(", ")}
     where id = $1 and garage_id = $2`,
    params,
  );
  revalidatePath(`/auftraege/${id}`);
  revalidatePath("/heute");
  redirect(`/auftraege/${id}`);
}

export async function sendPickupSmsTestAction(formData: FormData) {
  const session = await requireSession();
  const workOrderId = String(formData.get("work_order_id"));
  const preview = await previewPickupSms(session.garageId, workOrderId);
  await logTestSms({
    garageId: session.garageId,
    workOrderId,
    toPhone: preview.toPhone,
    body: preview.body,
  });
  revalidatePath(`/auftraege/${workOrderId}`);
  redirect(`/auftraege/${workOrderId}?sms=ok`);
}

export async function createInvoiceFromWorkOrderAction(formData: FormData) {
  const session = await requireSession();
  const workOrderId = String(formData.get("work_order_id"));
  const wo = await sqlOne<{
    id: string;
    garage_id: string;
    customer_id: string;
    offer_id: string | null;
    title: string;
  }>(`select * from work_orders where id = $1 and garage_id = $2`, [
    workOrderId,
    session.garageId,
  ]);
  if (!wo) throw new Error("Auftrag nicht gefunden.");

  const existing = await sqlOne<{ id: string }>(
    `select id from invoices where work_order_id = $1 and garage_id = $2`,
    [workOrderId, session.garageId],
  );
  if (existing) redirect(`/rechnungen/${existing.id}`);

  const garage = await getGarage(session);
  let items: Array<{
    description: string;
    quantity: number;
    unit: string;
    unit_price: number;
    vat_rate: number;
    line_total: number;
  }> = [];

  if (wo.offer_id) {
    const offerItems = await sql<{
      description: string;
      quantity: string;
      unit: string;
      unit_price: string;
      vat_rate: string;
      line_total: string;
    }>(
      `select description, quantity, unit, unit_price, vat_rate, line_total
       from offer_items where offer_id = $1 and garage_id = $2 order by position`,
      [wo.offer_id, session.garageId],
    );
    items = offerItems.map((i) => ({
      description: i.description,
      quantity: Number(i.quantity),
      unit: i.unit,
      unit_price: Number(i.unit_price),
      vat_rate: Number(i.vat_rate),
      line_total: Number(i.line_total),
    }));
  }

  if (!items.length) {
    const vat = Number(garage.default_vat_rate);
    items = [
      {
        description: wo.title,
        quantity: 1,
        unit: "Pauschale",
        unit_price: 150,
        vat_rate: vat,
        line_total: 150,
      },
    ];
  }

  const subtotal = money(items.reduce((s, i) => s + i.line_total, 0));
  const vat_total = money(
    items.reduce((s, i) => s + i.line_total * (i.vat_rate / 100), 0),
  );
  const total = money(subtotal + vat_total);
  const number = await nextDocumentNumber(session.garageId, "invoice");
  const seq = number.replace(/\D/g, "") || "1";
  const qr_reference = buildQrReference(`1${seq}`);

  const bankAccountId = String(formData.get("bank_account_id") || "") || null;
  const bank = bankAccountId
    ? await sqlOne<{
        id: string;
        iban: string;
        qr_iban: string | null;
        bank_name: string | null;
        payment_terms_days: number;
        approved: boolean;
      }>(
        `select * from bank_accounts where id=$1 and garage_id=$2 and approved=true`,
        [bankAccountId, session.garageId],
      )
    : await sqlOne<{
        id: string;
        iban: string;
        qr_iban: string | null;
        bank_name: string | null;
        payment_terms_days: number;
        approved: boolean;
      }>(
        `select * from bank_accounts where garage_id=$1 and is_default=true and approved=true limit 1`,
        [session.garageId],
      );

  const terms = bank?.payment_terms_days ?? 30;
  const snapshotIban = bank?.iban || garage.iban;
  const snapshotQrIban = bank?.qr_iban || bank?.iban || garage.iban;
  const snapshotBank = bank?.bank_name || garage.bank_name;
  const snapshotGarage = garage.legal_name;
  const snapshotAddress = `${garage.street}, ${garage.zip} ${garage.city}`;
  const snapshotMwst = garage.mwst_number;
  const snapshotJson = JSON.stringify({
    garage: {
      legal_name: garage.legal_name,
      street: garage.street,
      zip: garage.zip,
      city: garage.city,
      mwst_number: garage.mwst_number,
      phone: garage.phone,
      email: garage.email,
    },
    bank: {
      iban: snapshotIban,
      qr_iban: snapshotQrIban,
      bank_name: snapshotBank,
    },
    frozen_at: new Date().toISOString(),
  });

  const invoice = await sqlOne<{ id: string }>(
    `insert into invoices (
      garage_id, work_order_id, customer_id, number, status, issue_date, due_date,
      subtotal, vat_total, total, qr_reference,
      bank_account_id, snapshot_iban, snapshot_qr_iban, snapshot_bank_name,
      snapshot_garage_name, snapshot_garage_address, snapshot_mwst, snapshot_json,
      issued_config_frozen
    ) values (
      $1,$2,$3,$4,'entwurf', current_date, current_date + $9::int, $5,$6,$7,$8,
      $10,$11,$12,$13,$14,$15,$16,$17, false
    )
    returning id`,
    [
      session.garageId,
      workOrderId,
      wo.customer_id,
      number,
      subtotal,
      vat_total,
      total,
      qr_reference,
      terms,
      bank?.id ?? null,
      snapshotIban,
      snapshotQrIban,
      snapshotBank,
      snapshotGarage,
      snapshotAddress,
      snapshotMwst,
      snapshotJson,
    ],
  );

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    await sql(
      `insert into invoice_items (
        invoice_id, garage_id, position, description, quantity, unit,
        unit_price, vat_rate, line_total
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        invoice!.id,
        session.garageId,
        i + 1,
        item.description,
        item.quantity,
        item.unit,
        item.unit_price,
        item.vat_rate,
        item.line_total,
      ],
    );
  }

  await sql(
    `update work_orders set invoice_status = 'entwurf'
     where id = $1 and garage_id = $2`,
    [workOrderId, session.garageId],
  );

  revalidatePath(`/auftraege/${workOrderId}`);
  redirect(`/rechnungen/${invoice!.id}`);
}

export async function finalizeInvoiceAction(formData: FormData) {
  const session = await requireSession();
  const invoiceId = String(formData.get("invoice_id"));
  const inv = await sqlOne<{
    id: string;
    work_order_id: string | null;
    sales_offer_id: string | null;
    inventory_vehicle_id: string | null;
    tax_check_done: boolean;
    subtotal: string;
  }>(`select * from invoices where id = $1 and garage_id = $2`, [
    invoiceId,
    session.garageId,
  ]);
  if (!inv) throw new Error("Rechnung nicht gefunden.");
  if (inv.sales_offer_id && !inv.tax_check_done) {
    throw new Error("Verkaufs-Steuerregeln müssen vor Ausstellung geprüft werden.");
  }
  await sql(
    `update invoices set status = 'gestellt', issued_config_frozen = true
     where id = $1 and garage_id = $2`,
    [invoiceId, session.garageId],
  );
  if (inv.work_order_id) {
    await sql(
      `update work_orders set invoice_status = 'gestellt'
       where id = $1 and garage_id = $2`,
      [inv.work_order_id, session.garageId],
    );
  }
  if (inv.inventory_vehicle_id) {
    await sql(
      `update inventory_vehicles set
         status = 'verkauft',
         sold_at = coalesce(sold_at, now()),
         sold_price = $3,
         updated_at = now()
       where id = $1 and garage_id = $2`,
      [inv.inventory_vehicle_id, session.garageId, Number(inv.subtotal)],
    );
  }
  revalidatePath(`/rechnungen/${invoiceId}`);
  if (inv.inventory_vehicle_id) revalidatePath(`/bestand/${inv.inventory_vehicle_id}`);
  redirect(`/rechnungen/${invoiceId}`);
}
