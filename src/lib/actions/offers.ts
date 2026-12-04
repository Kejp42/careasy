"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "../auth";
import { sql, sqlOne } from "../db";
import { nextDocumentNumber } from "../garage";
import { suggestPrice, templateLabel } from "../pricing";

function money(n: number) {
  return Math.round(n * 100) / 100;
}

export async function createOfferAction(formData: FormData) {
  const session = await requireSession();
  const customerId = String(formData.get("customer_id"));
  const vehicleId = String(formData.get("vehicle_id"));
  const templateCode = String(formData.get("template_code") || "");
  const vatRate = Number(formData.get("vat_rate") || 8.1);
  const discount = money(Number(formData.get("discount_amount") || 0));
  const laborMinutes = formData.get("labor_minutes")
    ? Number(formData.get("labor_minutes"))
    : null;
  const partsCost = money(Number(formData.get("parts_cost") || 0));
  const vehicleFeatures = String(formData.get("vehicle_features") || "");
  const offerDate = String(formData.get("offer_date") || new Date().toISOString().slice(0, 10));
  const notes = String(formData.get("notes") || "");

  const ownedCustomer = await sqlOne(
    `select id from customers where id = $1 and garage_id = $2`,
    [customerId, session.garageId],
  );
  const vehicle = await sqlOne<{
    id: string;
    make: string;
    model: string;
    year: number | null;
  }>(`select id, make, model, year from vehicles where id = $1 and garage_id = $2`, [
    vehicleId,
    session.garageId,
  ]);
  if (!ownedCustomer || !vehicle) throw new Error("Kunde/Fahrzeug ungültig.");

  const suggestion = templateCode
    ? await suggestPrice({
        garageId: session.garageId,
        templateCode,
        vehicle,
      })
    : null;

  const serviceLabel =
    String(formData.get("service_label") || "") ||
    (templateCode ? templateLabel(templateCode) : "Serviceofferte");
  const title = String(formData.get("title") || serviceLabel);

  const descriptions = formData.getAll("item_description").map(String);
  const quantities = formData.getAll("item_qty").map(Number);
  const prices = formData.getAll("item_price").map(Number);
  const units = formData.getAll("item_unit").map(String);

  let items = descriptions
    .map((description, i) => {
      const quantity = quantities[i] || 1;
      const unit_price = prices[i] || 0;
      return {
        description,
        quantity,
        unit: units[i] || "Stk",
        unit_price,
        line_total: money(quantity * unit_price),
        vat_rate: vatRate,
      };
    })
    .filter((i) => i.description.trim());

  // If no line items but final price provided, create one position
  const finalPrice = formData.get("final_price");
  if (!items.length && finalPrice != null && String(finalPrice) !== "") {
    const unit_price = money(Number(finalPrice));
    items = [
      {
        description: serviceLabel,
        quantity: 1,
        unit: "Pauschale",
        unit_price,
        line_total: unit_price,
        vat_rate: vatRate,
      },
    ];
  }

  if (!items.length) throw new Error("Mindestens eine Position oder finaler Preis nötig.");

  const itemsSubtotal = money(items.reduce((s, i) => s + i.line_total, 0));
  const net_price = money(Math.max(0, itemsSubtotal - discount));
  const vat_total = money(net_price * (vatRate / 100));
  const total = money(net_price + vat_total);
  const number = await nextDocumentNumber(session.garageId, "offer");

  // Freeze suggestion on the offer at creation time
  const offer = await sqlOne<{ id: string }>(
    `insert into offers (
      garage_id, customer_id, vehicle_id, number, status, title, valid_until, notes,
      subtotal, vat_total, total, template_code, service_label, vehicle_features,
      labor_minutes, parts_cost, discount_amount, net_price, offer_date,
      suggested_min, suggested_max, suggestion_mode, suggestion_rationale, final_price_set_by
    ) values (
      $1,$2,$3,$4,'offen',$5, current_date + 30, $6,
      $7,$8,$9,$10,$11,$12,
      $13,$14,$15,$16,$17::date,
      $18,$19,$20,$21,$22
    ) returning id`,
    [
      session.garageId,
      customerId,
      vehicleId,
      number,
      title,
      notes || null,
      itemsSubtotal,
      vat_total,
      total,
      templateCode || null,
      serviceLabel,
      vehicleFeatures || null,
      laborMinutes,
      partsCost,
      discount,
      net_price,
      offerDate,
      suggestion?.min ?? null,
      suggestion?.max ?? null,
      suggestion?.mode ?? "manual",
      suggestion?.rationale ?? null,
      session.fullName,
    ],
  );
  if (!offer) throw new Error("Offerte konnte nicht erstellt werden.");

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    await sql(
      `insert into offer_items (
        offer_id, garage_id, position, description, quantity, unit,
        unit_price, vat_rate, line_total
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        offer.id,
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

  revalidatePath("/offerten");
  redirect(`/offerten/${offer.id}`);
}

export async function updateOfferStatusAction(formData: FormData) {
  const session = await requireSession();
  const offerId = String(formData.get("offer_id"));
  const status = String(formData.get("status"));
  if (!["offen", "angenommen", "abgelehnt"].includes(status)) {
    throw new Error("Ungültiger Status.");
  }
  const offer = await sqlOne<{ id: string; status: string }>(
    `select id, status from offers where id = $1 and garage_id = $2`,
    [offerId, session.garageId],
  );
  if (!offer) throw new Error("Offerte nicht gefunden.");

  if (status === "angenommen") {
    // Delegate to accept flow
    const fd = new FormData();
    fd.set("offer_id", offerId);
    await acceptOfferAction(fd);
    return;
  }

  await sql(
    `update offers set
       status = $3,
       rejected_at = case when $3 = 'abgelehnt' then now() else rejected_at end
     where id = $1 and garage_id = $2`,
    [offerId, session.garageId, status],
  );
  revalidatePath(`/offerten/${offerId}`);
  redirect(`/offerten/${offerId}`);
}

export async function acceptOfferAction(formData: FormData) {
  const session = await requireSession();
  const offerId = String(formData.get("offer_id"));
  const offer = await sqlOne<{
    id: string;
    garage_id: string;
    customer_id: string;
    vehicle_id: string;
    title: string;
    status: string;
    total: string;
  }>(`select * from offers where id = $1 and garage_id = $2`, [
    offerId,
    session.garageId,
  ]);
  if (!offer) throw new Error("Offerte nicht gefunden.");
  if (offer.status === "angenommen") {
    const existing = await sqlOne<{ id: string }>(
      `select id from work_orders where offer_id = $1 and garage_id = $2`,
      [offerId, session.garageId],
    );
    if (existing) redirect(`/auftraege/${existing.id}`);
  }

  await sql(
    `update offers set status = 'angenommen', accepted_at = now(), billed_amount = coalesce(billed_amount, total)
     where id = $1 and garage_id = $2`,
    [offerId, session.garageId],
  );

  const number = await nextDocumentNumber(session.garageId, "work_order");
  const wo = await sqlOne<{ id: string }>(
    `insert into work_orders (
      garage_id, offer_id, customer_id, vehicle_id, number, title, status, invoice_status,
      extra_work_status
    ) values ($1,$2,$3,$4,$5,$6,'geplant','keine','keine')
    returning id`,
    [
      session.garageId,
      offer.id,
      offer.customer_id,
      offer.vehicle_id,
      number,
      offer.title,
    ],
  );
  revalidatePath("/auftraege");
  revalidatePath(`/offerten/${offerId}`);
  redirect(`/auftraege/${wo!.id}`);
}

export async function setExtraWorkApprovalAction(formData: FormData) {
  const session = await requireSession();
  const workOrderId = String(formData.get("work_order_id"));
  const status = String(formData.get("extra_work_status"));
  const note = String(formData.get("extra_work_note") || "");
  const amount = formData.get("extra_work_amount")
    ? money(Number(formData.get("extra_work_amount")))
    : null;

  if (!["keine", "beantragt", "freigegeben", "abgelehnt"].includes(status)) {
    throw new Error("Ungültiger Freigabestatus.");
  }

  const wo = await sqlOne(
    `select id from work_orders where id = $1 and garage_id = $2`,
    [workOrderId, session.garageId],
  );
  if (!wo) throw new Error("Auftrag nicht gefunden.");

  await sql(
    `update work_orders set
       extra_work_status = $3,
       extra_work_note = $4,
       extra_work_amount = $5,
       needs_approval = ($3 = 'beantragt'),
       approval_note = case when $3 = 'beantragt' then $4 else approval_note end
     where id = $1 and garage_id = $2`,
    [workOrderId, session.garageId, status, note || null, amount],
  );
  revalidatePath(`/auftraege/${workOrderId}`);
  revalidatePath("/heute");
  redirect(`/auftraege/${workOrderId}`);
}
