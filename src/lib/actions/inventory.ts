"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "../auth";
import { sql, sqlOne } from "../db";
import { getGarage } from "../garage";
import {
  computeSaleTotals,
  money,
  type InventoryStatus,
} from "../inventory";
import { buildQrReference } from "../qr-reference";

async function nextSalesOfferNumber(garageId: string) {
  // Align counter with existing offers (demo seeds may leave gaps/collisions).
  await sql(
    `update garages g
     set next_sales_offer_number = greatest(
       g.next_sales_offer_number,
       coalesce((
         select max(nullif(regexp_replace(number, '\\D', '', 'g'), '')::int)
         from sales_offers where garage_id = $1
       ), 0) + 1
     )
     where g.id = $1`,
    [garageId],
  );
  const rows = await sql<{
    sales_offer_prefix: string;
    next_sales_offer_number: number;
  }>(
    `update garages
     set next_sales_offer_number = next_sales_offer_number + 1
     where id = $1
     returning sales_offer_prefix, next_sales_offer_number - 1 as next_sales_offer_number`,
    [garageId],
  );
  const g = rows[0];
  return `${g.sales_offer_prefix}-${String(g.next_sales_offer_number).padStart(4, "0")}`;
}

export async function toggleInventoryModuleAction(formData: FormData) {
  const session = await requireSession();
  const enabled = String(formData.get("enabled")) === "1";
  await sql(`update garages set modules_inventory = $2 where id = $1`, [
    session.garageId,
    enabled,
  ]);
  revalidatePath("/einstellungen");
  revalidatePath("/bestand");
  redirect("/einstellungen");
}

export async function createInventoryVehicleAction(formData: FormData) {
  const session = await requireSession();
  const make = String(formData.get("make") || "").trim();
  const model = String(formData.get("model") || "").trim();
  if (!make || !model) throw new Error("Marke und Modell nötig.");

  const purchase = formData.get("purchase_price")
    ? money(Number(formData.get("purchase_price")))
    : null;
  const prep = money(Number(formData.get("prep_cost") || 0));
  const sale = formData.get("sale_price")
    ? money(Number(formData.get("sale_price")))
    : null;
  const photo = String(formData.get("photo_url") || "").trim();
  const photos = photo ? [photo] : [];

  const row = await sqlOne<{ id: string }>(
    `insert into inventory_vehicles (
      garage_id, plate, make, model, year, first_registration, mileage_km,
      purchase_price, prep_cost, asking_price, sale_price, status, vin, color,
      photos, acquired_at, notes
    ) values (
      $1,$2,$3,$4,$5,$6::date,$7,
      $8,$9,$10,$10,$11,$12,$13,
      $14,$15::date,$16
    ) returning id`,
    [
      session.garageId,
      String(formData.get("plate") || "") || null,
      make,
      model,
      formData.get("year") ? Number(formData.get("year")) : null,
      String(formData.get("first_registration") || "") || null,
      formData.get("mileage_km") ? Number(formData.get("mileage_km")) : null,
      purchase,
      prep,
      sale,
      String(formData.get("status") || "verfuegbar"),
      String(formData.get("vin") || "") || null,
      String(formData.get("color") || "") || null,
      photos,
      String(formData.get("acquired_at") || new Date().toISOString().slice(0, 10)),
      String(formData.get("notes") || "") || null,
    ],
  );
  revalidatePath("/bestand");
  redirect(`/bestand/${row!.id}`);
}

export async function updateInventoryVehicleAction(formData: FormData) {
  const session = await requireSession();
  const id = String(formData.get("inventory_vehicle_id"));
  const status = String(formData.get("status")) as InventoryStatus;
  const sale = formData.get("sale_price")
    ? money(Number(formData.get("sale_price")))
    : null;
  const prep = money(Number(formData.get("prep_cost") || 0));
  const purchase = formData.get("purchase_price")
    ? money(Number(formData.get("purchase_price")))
    : null;

  await sql(
    `update inventory_vehicles set
      plate = $3,
      make = $4,
      model = $5,
      year = $6,
      first_registration = $7::date,
      mileage_km = $8,
      purchase_price = $9,
      prep_cost = $10,
      asking_price = $11,
      sale_price = $11,
      status = $12,
      vin = $13,
      color = $14,
      notes = $15,
      reserved_at = case
        when $12 = 'reserviert' and (reserved_at is null or status <> 'reserviert') then now()
        when $12 <> 'reserviert' then null
        else reserved_at end,
      sold_at = case
        when $12 = 'verkauft' and sold_at is null then now()
        when $12 <> 'verkauft' then null
        else sold_at end,
      sold_price = case when $12 = 'verkauft' then $11 else sold_price end,
      updated_at = now()
     where id = $1 and garage_id = $2`,
    [
      id,
      session.garageId,
      String(formData.get("plate") || "") || null,
      String(formData.get("make") || ""),
      String(formData.get("model") || ""),
      formData.get("year") ? Number(formData.get("year")) : null,
      String(formData.get("first_registration") || "") || null,
      formData.get("mileage_km") ? Number(formData.get("mileage_km")) : null,
      purchase,
      prep,
      sale,
      status,
      String(formData.get("vin") || "") || null,
      String(formData.get("color") || "") || null,
      String(formData.get("notes") || "") || null,
    ],
  );
  revalidatePath(`/bestand/${id}`);
  revalidatePath("/bestand");
  redirect(`/bestand/${id}`);
}

export async function addProspectAction(formData: FormData) {
  const session = await requireSession();
  const vehicleId = String(formData.get("inventory_vehicle_id"));
  const owned = await sqlOne(
    `select id from inventory_vehicles where id = $1 and garage_id = $2`,
    [vehicleId, session.garageId],
  );
  if (!owned) throw new Error("Fahrzeug nicht gefunden.");

  await sql(
    `insert into inventory_prospects (
      garage_id, inventory_vehicle_id, customer_id, first_name, last_name,
      company_name, email, phone, notes, status
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      session.garageId,
      vehicleId,
      String(formData.get("customer_id") || "") || null,
      String(formData.get("first_name") || "") || null,
      String(formData.get("last_name") || "") || null,
      String(formData.get("company_name") || "") || null,
      String(formData.get("email") || "") || null,
      String(formData.get("phone") || "") || null,
      String(formData.get("notes") || "") || null,
      String(formData.get("status") || "interessiert"),
    ],
  );
  revalidatePath(`/bestand/${vehicleId}`);
  redirect(`/bestand/${vehicleId}`);
}

export async function scheduleTestDriveAction(formData: FormData) {
  const session = await requireSession();
  const vehicleId = String(formData.get("inventory_vehicle_id"));
  const prospectId =
    String(
      formData.get("test_drive_prospect_id") ||
        formData.get("prospect_id") ||
        "",
    ) || null;
  const date = String(formData.get("date"));
  const startTime = String(formData.get("start_time") || "14:00");
  const duration = Number(formData.get("duration_min") || 60);
  const employeeId = String(formData.get("employee_id") || "") || null;

  const vehicle = await sqlOne<{ make: string; model: string; plate: string | null }>(
    `select make, model, plate from inventory_vehicles where id = $1 and garage_id = $2`,
    [vehicleId, session.garageId],
  );
  if (!vehicle) throw new Error("Fahrzeug nicht gefunden.");

  let prospectName = "Interessent";
  if (prospectId) {
    const p = await sqlOne<{ first_name: string | null; last_name: string | null }>(
      `select first_name, last_name from inventory_prospects
       where id = $1 and garage_id = $2`,
      [prospectId, session.garageId],
    );
    if (p) prospectName = [p.first_name, p.last_name].filter(Boolean).join(" ") || prospectName;
  }

  const startsLocal = `${date}T${startTime}:00`;
  // Store as Zurich-local interpreted via timestamptz from ISO with offset later in UI;
  // here we use AT TIME ZONE pattern via timestamp string + interval.
  const startRow = await sqlOne<{ starts_at: string; ends_at: string }>(
    `select
       ($1::timestamp AT TIME ZONE 'Europe/Zurich') as starts_at,
       ($1::timestamp AT TIME ZONE 'Europe/Zurich') + ($2 || ' minutes')::interval as ends_at`,
    [startsLocal, String(duration)],
  );

  const title = `Probefahrt ${vehicle.make} ${vehicle.model}${vehicle.plate ? ` (${vehicle.plate})` : ""} – ${prospectName}`;

  await sql(
    `insert into appointments (
      garage_id, employee_id, inventory_vehicle_id, prospect_id, kind, title,
      starts_at, ends_at, buffer_before_min, buffer_after_min, notes
    ) values ($1,$2,$3,$4,'probefahrt',$5,$6,$7,10,10,$8)`,
    [
      session.garageId,
      employeeId,
      vehicleId,
      prospectId,
      title,
      startRow!.starts_at,
      startRow!.ends_at,
      String(formData.get("notes") || "") || null,
    ],
  );

  if (prospectId) {
    await sql(
      `update inventory_prospects set status = 'probefahrt'
       where id = $1 and garage_id = $2 and status = 'interessiert'`,
      [prospectId, session.garageId],
    );
  }

  revalidatePath(`/bestand/${vehicleId}`);
  revalidatePath("/kalender");
  redirect(`/bestand/${vehicleId}?probefahrt=ok`);
}

export async function createSalesOfferAction(formData: FormData) {
  const session = await requireSession();
  const vehicleId = String(formData.get("inventory_vehicle_id"));
  const prospectId = String(formData.get("prospect_id") || "") || null;
  const salePrice = money(Number(formData.get("sale_price")));
  const vatRate = Number(formData.get("vat_rate") || 8.1);
  const taxRegime = String(formData.get("tax_regime") || "normal");
  const garage = await getGarage(session);

  const vehicle = await sqlOne<{ make: string; model: string }>(
    `select make, model from inventory_vehicles where id = $1 and garage_id = $2`,
    [vehicleId, session.garageId],
  );
  if (!vehicle) throw new Error("Fahrzeug nicht gefunden.");

  const { vat_total, total } = computeSaleTotals(salePrice, vatRate, taxRegime);
  const number = await nextSalesOfferNumber(session.garageId);
  const title =
    String(formData.get("title") || "") ||
    `Verkaufsofferte ${vehicle.make} ${vehicle.model}`;

  const offer = await sqlOne<{ id: string }>(
    `insert into sales_offers (
      garage_id, inventory_vehicle_id, prospect_id, number, status, title,
      sale_price, vat_rate, vat_total, total, tax_regime, notes, offer_date, valid_until
    ) values (
      $1,$2,$3,$4,'offen',$5,$6,$7,$8,$9,$10,$11, $12::date, $12::date + 14
    ) returning id`,
    [
      session.garageId,
      vehicleId,
      prospectId,
      number,
      title,
      salePrice,
      vatRate || Number(garage.default_vat_rate),
      vat_total,
      total,
      taxRegime,
      String(formData.get("notes") || "") || null,
      String(formData.get("offer_date") || new Date().toISOString().slice(0, 10)),
    ],
  );

  if (prospectId) {
    await sql(
      `update inventory_prospects set status = 'offerte'
       where id = $1 and garage_id = $2`,
      [prospectId, session.garageId],
    );
  }

  revalidatePath(`/bestand/${vehicleId}`);
  redirect(`/bestand/verkaufsofferten/${offer!.id}`);
}

export async function acceptSalesOfferAction(formData: FormData) {
  const session = await requireSession();
  const offerId = String(formData.get("sales_offer_id"));
  const offer = await sqlOne<{
    id: string;
    inventory_vehicle_id: string;
    sale_price: string;
    vat_rate: string;
    vat_total: string;
    total: string;
    tax_regime: string;
    title: string;
    prospect_id: string | null;
    status: string;
  }>(`select * from sales_offers where id = $1 and garage_id = $2`, [
    offerId,
    session.garageId,
  ]);
  if (!offer) throw new Error("Verkaufsofferte nicht gefunden.");
  if (offer.status !== "offen") throw new Error("Offerte ist nicht offen.");

  await sql(
    `update sales_offers set status = 'angenommen', accepted_at = now()
     where id = $1 and garage_id = $2`,
    [offerId, session.garageId],
  );
  await sql(
    `update inventory_vehicles set
       status = 'reserviert',
       reserved_at = coalesce(reserved_at, now()),
       sale_price = $3,
       asking_price = $3,
       updated_at = now()
     where id = $1 and garage_id = $2 and status <> 'verkauft'`,
    [offer.inventory_vehicle_id, session.garageId, Number(offer.sale_price)],
  );

  // Rechnungsentwurf – Steuerprüfung noch offen
  const garage = await getGarage(session);
  const number = await (async () => {
    const rows = await sql<{
      invoice_prefix: string;
      next_invoice_number: number;
    }>(
      `update garages
       set next_invoice_number = next_invoice_number + 1
       where id = $1
       returning invoice_prefix, next_invoice_number - 1 as next_invoice_number`,
      [session.garageId],
    );
    const g = rows[0];
    return `${g.invoice_prefix}-${String(g.next_invoice_number).padStart(4, "0")}`;
  })();
  const seq = number.replace(/\D/g, "") || "1";
  const qr_reference = buildQrReference(`1${seq}`);

  // customer_id: try linked customer from prospect, else null-safe use first related
  let customerId: string | null = null;
  if (offer.prospect_id) {
    const p = await sqlOne<{ customer_id: string | null }>(
      `select customer_id from inventory_prospects where id = $1 and garage_id = $2`,
      [offer.prospect_id, session.garageId],
    );
    customerId = p?.customer_id ?? null;
  }
  if (!customerId) {
    // Demo-Fallback: Anna Fischer als Platzhalter-Käufer wenn kein Kunde verknüpft
    const fallback = await sqlOne<{ id: string }>(
      `select id from customers where garage_id = $1 order by created_at limit 1`,
      [session.garageId],
    );
    customerId = fallback?.id ?? null;
  }
  if (!customerId) throw new Error("Kein Kunde für Rechnungsentwurf.");

  const invoice = await sqlOne<{ id: string }>(
    `insert into invoices (
      garage_id, work_order_id, customer_id, sales_offer_id, inventory_vehicle_id,
      number, status, issue_date, due_date, subtotal, vat_total, total, qr_reference,
      tax_regime, tax_check_done, notes
    ) values (
      $1, NULL, $2, $3, $4,
      $5, 'entwurf', current_date, current_date + 30, $6, $7, $8, $9,
      $10, false, $11
    ) returning id`,
    [
      session.garageId,
      customerId,
      offer.id,
      offer.inventory_vehicle_id,
      number,
      Number(offer.sale_price),
      Number(offer.vat_total),
      Number(offer.total),
      qr_reference,
      offer.tax_regime,
      "Rechnungsentwurf aus Verkaufsofferte – Steuerregeln vor Ausstellung prüfen",
    ],
  );

  await sql(
    `insert into invoice_items (
      invoice_id, garage_id, position, description, quantity, unit,
      unit_price, vat_rate, line_total
    ) values ($1,$2,1,$3,1,'Stk',$4,$5,$4)`,
    [
      invoice!.id,
      session.garageId,
      offer.title,
      Number(offer.sale_price),
      Number(offer.vat_rate) || Number(garage.default_vat_rate),
    ],
  );

  await sql(
    `update sales_offers set invoice_id = $3 where id = $1 and garage_id = $2`,
    [offerId, session.garageId, invoice!.id],
  );

  revalidatePath(`/bestand/verkaufsofferten/${offerId}`);
  revalidatePath(`/bestand/${offer.inventory_vehicle_id}`);
  redirect(`/rechnungen/${invoice!.id}?verkauf=1`);
}

export async function rejectSalesOfferAction(formData: FormData) {
  const session = await requireSession();
  const offerId = String(formData.get("sales_offer_id"));
  await sql(
    `update sales_offers set status = 'abgelehnt', rejected_at = now()
     where id = $1 and garage_id = $2 and status = 'offen'`,
    [offerId, session.garageId],
  );
  revalidatePath(`/bestand/verkaufsofferten/${offerId}`);
  redirect(`/bestand/verkaufsofferten/${offerId}`);
}

export async function confirmSalesTaxCheckAction(formData: FormData) {
  const session = await requireSession();
  const invoiceId = String(formData.get("invoice_id"));
  const notes = String(formData.get("tax_check_notes") || "");
  const regime = String(formData.get("tax_regime") || "normal");

  await sql(
    `update invoices set
       tax_check_done = true,
       tax_regime = $3,
       tax_check_notes = $4,
       tax_checked_by = $5,
       tax_checked_at = now()
     where id = $1 and garage_id = $2`,
    [invoiceId, session.garageId, regime, notes || null, session.fullName],
  );
  revalidatePath(`/rechnungen/${invoiceId}`);
  redirect(`/rechnungen/${invoiceId}`);
}

export async function createInternalWorkOrderAction(formData: FormData) {
  const session = await requireSession();
  const vehicleId = String(formData.get("inventory_vehicle_id"));
  const title = String(formData.get("title") || "Aufbereitung Bestandsfahrzeug");
  const cost = money(Number(formData.get("allocated_cost") || 0));
  const date = String(formData.get("date") || new Date().toISOString().slice(0, 10));
  const startTime = String(formData.get("start_time") || "09:00");
  const duration = Number(formData.get("duration_min") || 120);
  const employeeId = String(formData.get("employee_id") || "") || null;
  const resourceId = String(formData.get("resource_id") || "") || null;

  const vehicle = await sqlOne<{ make: string; model: string; plate: string | null }>(
    `select make, model, plate from inventory_vehicles where id = $1 and garage_id = $2`,
    [vehicleId, session.garageId],
  );
  if (!vehicle) throw new Error("Fahrzeug nicht gefunden.");

  const count = await sqlOne<{ c: number }>(
    `select count(*)::int as c from work_orders where garage_id = $1`,
    [session.garageId],
  );
  const number = `WA-${String((count?.c ?? 0) + 1).padStart(4, "0")}`;

  const wo = await sqlOne<{ id: string }>(
    `insert into work_orders (
      garage_id, inventory_vehicle_id, number, title, status, invoice_status,
      is_internal, allocated_cost, notes
    ) values ($1,$2,$3,$4,'geplant','keine', true, $5, $6)
    returning id`,
    [
      session.garageId,
      vehicleId,
      number,
      title,
      cost,
      String(formData.get("notes") || "") || "Intern – Kosten dem Bestandsfahrzeug zurechnen",
    ],
  );

  const startsLocal = `${date}T${startTime}:00`;
  const startRow = await sqlOne<{ starts_at: string; ends_at: string }>(
    `select
       ($1::timestamp AT TIME ZONE 'Europe/Zurich') as starts_at,
       ($1::timestamp AT TIME ZONE 'Europe/Zurich') + ($2 || ' minutes')::interval as ends_at`,
    [startsLocal, String(duration)],
  );

  await sql(
    `insert into appointments (
      garage_id, work_order_id, employee_id, resource_id, inventory_vehicle_id,
      kind, title, starts_at, ends_at, buffer_before_min, buffer_after_min, notes
    ) values ($1,$2,$3,$4,$5,'aufbereitung',$6,$7,$8,0,15,$9)`,
    [
      session.garageId,
      wo!.id,
      employeeId,
      resourceId,
      vehicleId,
      title,
      startRow!.starts_at,
      startRow!.ends_at,
      "Interner Bestandsauftrag",
    ],
  );

  // Kosten dem Fahrzeug zurechnen
  if (cost > 0) {
    await sql(
      `update inventory_vehicles
       set prep_cost = coalesce(prep_cost,0) + $3,
           status = case when status = 'verfuegbar' then 'in_aufbereitung' else status end,
           updated_at = now()
       where id = $1 and garage_id = $2`,
      [vehicleId, session.garageId, cost],
    );
  }

  revalidatePath(`/bestand/${vehicleId}`);
  revalidatePath("/kalender");
  revalidatePath(`/auftraege/${wo!.id}`);
  redirect(`/auftraege/${wo!.id}`);
}
