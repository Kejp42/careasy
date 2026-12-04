"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "../auth";
import { sql } from "../db";

export async function createCustomerAction(formData: FormData) {
  const session = await requireSession();
  const customerType = String(formData.get("customer_type") || "privat");
  const rows = await sql<{ id: string }>(
    `insert into customers (
      garage_id, customer_type, company_name, first_name, last_name,
      email, phone, street, zip, city, notes
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    returning id`,
    [
      session.garageId,
      customerType,
      formData.get("company_name") || null,
      formData.get("first_name") || null,
      formData.get("last_name") || null,
      formData.get("email") || null,
      formData.get("phone") || null,
      formData.get("street") || null,
      formData.get("zip") || null,
      formData.get("city") || null,
      formData.get("notes") || null,
    ],
  );
  revalidatePath("/kunden");
  redirect(`/kunden/${rows[0].id}`);
}

export async function createVehicleAction(formData: FormData) {
  const session = await requireSession();
  const customerId = String(formData.get("customer_id"));
  const owned = await sql(
    `select id from customers where id = $1 and garage_id = $2`,
    [customerId, session.garageId],
  );
  if (!owned[0]) throw new Error("Kunde nicht gefunden.");

  await sql(
    `insert into vehicles (
      garage_id, customer_id, plate, make, model, year, vin, color, mileage_km, notes
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      session.garageId,
      customerId,
      String(formData.get("plate") || "").toUpperCase(),
      formData.get("make"),
      formData.get("model"),
      formData.get("year") ? Number(formData.get("year")) : null,
      formData.get("vin") || null,
      formData.get("color") || null,
      formData.get("mileage_km") ? Number(formData.get("mileage_km")) : null,
      formData.get("notes") || null,
    ],
  );
  revalidatePath(`/kunden/${customerId}`);
  revalidatePath("/fahrzeuge");
  redirect(`/kunden/${customerId}`);
}
