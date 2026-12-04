"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "../auth";
import { sql, sqlOne } from "../db";
import { computePurchaseLimits } from "../purchase";

function n(formData: FormData, key: string, fallback = 0) {
  const v = formData.get(key);
  if (v == null || String(v) === "") return fallback;
  return Number(v);
}

export async function upsertPurchaseCandidateAction(formData: FormData) {
  const session = await requireSession();
  const id = String(formData.get("candidate_id") || "");
  const make = String(formData.get("make") || "").trim();
  const model = String(formData.get("model") || "").trim();
  if (!make || !model) throw new Error("Marke/Modell nötig.");

  const saleLow = n(formData, "expected_sale_low");
  const saleMid = n(formData, "expected_sale_mid");
  const saleHigh = n(formData, "expected_sale_high");
  const costs = {
    transport: n(formData, "transport_cost"),
    parts: n(formData, "parts_cost"),
    labor: n(formData, "labor_cost"),
    external: n(formData, "external_cost"),
    prep: n(formData, "prep_cost"),
    other: n(formData, "other_cost"),
    reserve: n(formData, "reserve"),
    targetMargin: n(formData, "target_margin"),
  };
  const limits = computePurchaseLimits({
    saleLow,
    saleMid,
    saleHigh,
    ...costs,
  });

  const fields = [
    make,
    model,
    formData.get("year") ? Number(formData.get("year")) : null,
    String(formData.get("first_registration") || "") || null,
    formData.get("mileage_km") ? Number(formData.get("mileage_km")) : null,
    String(formData.get("plate") || "") || null,
    String(formData.get("vin") || "") || null,
    formData.get("asking_price") ? Number(formData.get("asking_price")) : null,
    String(formData.get("seller_name") || "") || null,
    String(formData.get("seller_phone") || "") || null,
    String(formData.get("seller_email") || "") || null,
    String(formData.get("damage_notes") || "") || null,
    costs.transport,
    costs.parts,
    costs.labor,
    costs.external,
    costs.prep,
    costs.other,
    costs.reserve,
    costs.targetMargin,
    saleLow || null,
    saleMid || null,
    saleHigh || null,
    limits.conservative,
    limits.mid,
    limits.optimistic,
    String(formData.get("decision") || "offen"),
    String(formData.get("decision_note") || "") || null,
  ];

  if (id) {
    await sql(
      `update purchase_candidates set
        make=$3, model=$4, year=$5, first_registration=$6::date, mileage_km=$7,
        plate=$8, vin=$9, asking_price=$10, seller_name=$11, seller_phone=$12, seller_email=$13,
        damage_notes=$14, transport_cost=$15, parts_cost=$16, labor_cost=$17, external_cost=$18,
        prep_cost=$19, other_cost=$20, reserve=$21, target_margin=$22,
        expected_sale_low=$23, expected_sale_mid=$24, expected_sale_high=$25,
        max_buy_conservative=$26, max_buy_mid=$27, max_buy_optimistic=$28,
        decision=$29, decision_note=$30, updated_at=now()
       where id=$1 and garage_id=$2`,
      [id, session.garageId, ...fields],
    );
    revalidatePath(`/ankauf/${id}`);
    redirect(`/ankauf/${id}`);
  }

  const row = await sqlOne<{ id: string }>(
    `insert into purchase_candidates (
      garage_id, make, model, year, first_registration, mileage_km, plate, vin, asking_price,
      seller_name, seller_phone, seller_email, damage_notes,
      transport_cost, parts_cost, labor_cost, external_cost, prep_cost, other_cost, reserve, target_margin,
      expected_sale_low, expected_sale_mid, expected_sale_high,
      max_buy_conservative, max_buy_mid, max_buy_optimistic, decision, decision_note
    ) values (
      $1,$2,$3,$4,$5::date,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29
    ) returning id`,
    [session.garageId, ...fields],
  );
  redirect(`/ankauf/${row!.id}`);
}

export async function addPurchaseComparableAction(formData: FormData) {
  const session = await requireSession();
  const candidateId = String(formData.get("candidate_id"));
  await sql(
    `insert into purchase_comparables (
      garage_id, purchase_candidate_id, source_url, source_date, price, make, model, year,
      mileage_km, equipment_note, damage_note, accident_known, is_listing, notes
    ) values ($1,$2,$3,$4::date,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [
      session.garageId,
      candidateId,
      String(formData.get("source_url") || "") || null,
      String(formData.get("source_date") || "") || null,
      formData.get("price") ? Number(formData.get("price")) : null,
      String(formData.get("make") || "") || null,
      String(formData.get("model") || "") || null,
      formData.get("year") ? Number(formData.get("year")) : null,
      formData.get("mileage_km") ? Number(formData.get("mileage_km")) : null,
      String(formData.get("equipment_note") || "") || null,
      String(formData.get("damage_note") || "") || null,
      String(formData.get("accident_known") || "") === "1",
      String(formData.get("is_listing") || "1") === "1",
      String(formData.get("notes") || "") || null,
    ],
  );
  revalidatePath(`/ankauf/${candidateId}`);
  redirect(`/ankauf/${candidateId}`);
}

export async function convertPurchaseToInventoryAction(formData: FormData) {
  const session = await requireSession();
  const id = String(formData.get("candidate_id"));
  const c = await sqlOne<{
    make: string;
    model: string;
    year: number | null;
    first_registration: string | null;
    mileage_km: number | null;
    plate: string | null;
    vin: string | null;
    asking_price: string | null;
    max_buy_mid: string | null;
    prep_cost: string | null;
    damage_notes: string | null;
  }>(`select * from purchase_candidates where id=$1 and garage_id=$2`, [
    id,
    session.garageId,
  ]);
  if (!c) throw new Error("Kandidat nicht gefunden.");

  const purchasePrice = Number(c.max_buy_mid || c.asking_price || 0);
  const inv = await sqlOne<{ id: string }>(
    `insert into inventory_vehicles (
      garage_id, plate, make, model, year, first_registration, mileage_km, vin,
      purchase_price, prep_cost, sale_price, asking_price, status, notes, acquired_at
    ) values (
      $1,$2,$3,$4,$5,$6::date,$7,$8,$9,$10,null,null,'in_aufbereitung',$11, current_date
    ) returning id`,
    [
      session.garageId,
      c.plate,
      c.make,
      c.model,
      c.year,
      c.first_registration,
      c.mileage_km,
      c.vin,
      purchasePrice,
      Number(c.prep_cost || 0),
      c.damage_notes,
    ],
  );
  await sql(
    `update purchase_candidates set
       decision='kaufen', inventory_vehicle_id=$3, status='uebernommen', updated_at=now()
     where id=$1 and garage_id=$2`,
    [id, session.garageId, inv!.id],
  );
  revalidatePath("/ankauf");
  revalidatePath("/bestand");
  redirect(`/bestand/${inv!.id}`);
}
