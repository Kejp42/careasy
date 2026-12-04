"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "../auth";
import { sql, sqlOne } from "../db";

/** Simulierter Ausweis-Scan: manuelle Felder + Bild-URL; unsichere Felder markierbar */
export async function saveRegistrationScanAction(formData: FormData) {
  const session = await requireSession();
  const imageUrl = String(formData.get("image_url") || "") || null;
  const vehicleId = String(formData.get("vehicle_id") || "") || null;
  const fields = {
    make: String(formData.get("make") || "").trim(),
    model: String(formData.get("model") || "").trim(),
    plate: String(formData.get("plate") || "").trim(),
    vin: String(formData.get("vin") || "").trim(),
    stammnummer: String(formData.get("stammnummer") || "").trim(),
    first_registration: String(formData.get("first_registration") || "").trim(),
  };
  const uncertain = formData
    .getAll("uncertain")
    .map(String)
    .filter(Boolean);

  const scan = await sqlOne<{ id: string }>(
    `insert into registration_scans (
      garage_id, vehicle_id, image_url, raw_fields_json, uncertain_fields, status
    ) values ($1,$2,$3,$4,$5,'entwurf') returning id`,
    [
      session.garageId,
      vehicleId,
      imageUrl,
      JSON.stringify(fields),
      uncertain,
    ],
  );
  redirect(`/ausweis/${scan!.id}`);
}

export async function confirmRegistrationScanAction(formData: FormData) {
  const session = await requireSession();
  const scanId = String(formData.get("scan_id"));
  const keepImage = String(formData.get("keep_image") || "") === "1";
  const applyToVehicle = String(formData.get("apply_to_vehicle") || "") === "1";
  const createNew = String(formData.get("create_new") || "") === "1";
  const customerId = String(formData.get("customer_id") || "");

  const scan = await sqlOne<{
    id: string;
    vehicle_id: string | null;
    image_url: string | null;
    raw_fields_json: string | null;
  }>(`select * from registration_scans where id=$1 and garage_id=$2`, [
    scanId,
    session.garageId,
  ]);
  if (!scan) throw new Error("Scan nicht gefunden.");

  const fields = JSON.parse(scan.raw_fields_json || "{}") as {
    make?: string;
    model?: string;
    plate?: string;
    vin?: string;
    stammnummer?: string;
    first_registration?: string;
  };

  // Suche bestehendes Fahrzeug
  let vehicleId = scan.vehicle_id;
  if (fields.vin || fields.stammnummer) {
    const existing = await sqlOne<{ id: string }>(
      `select id from vehicles
       where garage_id=$1
         and (
           ($2 <> '' and vin = $2)
           or ($3 <> '' and stammnummer = $3)
         )
       limit 1`,
      [session.garageId, fields.vin || "", fields.stammnummer || ""],
    );
    if (existing) vehicleId = existing.id;
  }

  if (createNew && customerId) {
    const v = await sqlOne<{ id: string }>(
      `insert into vehicles (
        garage_id, customer_id, plate, make, model, vin, stammnummer, first_registration
      ) values ($1,$2,$3,$4,$5,$6,$7,$8::date) returning id`,
      [
        session.garageId,
        customerId,
        fields.plate || "UNBEKANNT",
        fields.make || "Unbekannt",
        fields.model || "Unbekannt",
        fields.vin || null,
        fields.stammnummer || null,
        fields.first_registration || null,
      ],
    );
    vehicleId = v!.id;
  } else if (applyToVehicle && vehicleId) {
    await sql(
      `update vehicles set
         plate = coalesce(nullif($3,''), plate),
         make = coalesce(nullif($4,''), make),
         model = coalesce(nullif($5,''), model),
         vin = coalesce(nullif($6,''), vin),
         stammnummer = coalesce(nullif($7,''), stammnummer),
         first_registration = coalesce($8::date, first_registration)
       where id=$1 and garage_id=$2`,
      [
        vehicleId,
        session.garageId,
        fields.plate || "",
        fields.make || "",
        fields.model || "",
        fields.vin || "",
        fields.stammnummer || "",
        fields.first_registration || null,
      ],
    );
  }

  if (vehicleId && scan.image_url) {
    await sql(
      `insert into vehicle_photos (
        garage_id, vehicle_id, kind, url, title, is_title, keep_registration_image
      ) values ($1,$2,'ausweis',$3,'Fahrzeugausweis', false, $4)`,
      [session.garageId, vehicleId, scan.image_url, keepImage],
    );
  }

  await sql(
    `update registration_scans set
       status='bestaetigt',
       vehicle_id=$3,
       confirmed_json=$4,
       image_url = case when $5 then image_url else null end
     where id=$1 and garage_id=$2`,
    [
      scanId,
      session.garageId,
      vehicleId,
      JSON.stringify(fields),
      keepImage,
    ],
  );

  revalidatePath("/ausweis");
  revalidatePath("/fahrzeuge");
  redirect(vehicleId ? `/fahrzeuge` : `/ausweis/${scanId}`);
}
