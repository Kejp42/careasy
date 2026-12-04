"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dossierEconomics, summarizeWorks, workLineTotal } from "../accident";
import { requireSession } from "../auth";
import { sql, sqlOne } from "../db";
import { getGarage } from "../garage";
import { computeSaleTotals } from "../inventory";

export async function upsertAccidentCaseAction(formData: FormData) {
  const session = await requireSession();
  const id = String(formData.get("accident_case_id") || "");
  const inventoryId = String(formData.get("inventory_vehicle_id") || "") || null;
  const title = String(formData.get("title") || "").trim();
  const eventDate = String(formData.get("event_date") || "") || null;
  const source = String(formData.get("source") || "") || null;
  const openQuestions = String(formData.get("open_questions") || "") || null;
  const status = String(formData.get("status") || "offen");
  if (!title) throw new Error("Titel nötig.");

  if (id) {
    await sql(
      `update accident_cases set
         title=$3, event_date=$4::date, source=$5, open_questions=$6, status=$7,
         inventory_vehicle_id=coalesce($8, inventory_vehicle_id)
       where id=$1 and garage_id=$2`,
      [id, session.garageId, title, eventDate, source, openQuestions, status, inventoryId],
    );
    revalidatePath(`/unfall/${id}`);
    redirect(`/unfall/${id}`);
  }

  const row = await sqlOne<{ id: string }>(
    `insert into accident_cases (
      garage_id, inventory_vehicle_id, title, event_date, source, open_questions, status
    ) values ($1,$2,$3,$4::date,$5,$6,$7) returning id`,
    [session.garageId, inventoryId, title, eventDate, source, openQuestions, status],
  );
  redirect(`/unfall/${row!.id}`);
}

export async function addAccidentPartAction(formData: FormData) {
  const session = await requireSession();
  const caseId = String(formData.get("accident_case_id"));
  await sql(
    `insert into accident_parts (
      garage_id, accident_case_id, part_name, position_note, condition_note, open_question
    ) values ($1,$2,$3,$4,$5,$6)`,
    [
      session.garageId,
      caseId,
      String(formData.get("part_name") || "").trim(),
      String(formData.get("position_note") || "") || null,
      String(formData.get("condition_note") || "") || null,
      String(formData.get("open_question") || "") || null,
    ],
  );
  revalidatePath(`/unfall/${caseId}`);
  redirect(`/unfall/${caseId}`);
}

export async function addAccidentWorkAction(formData: FormData) {
  const session = await requireSession();
  const caseId = String(formData.get("accident_case_id"));
  const workOrderId = String(formData.get("work_order_id") || "") || null;

  if (workOrderId) {
    const exists = await sqlOne(
      `select id from accident_works where garage_id=$1 and work_order_id=$2`,
      [session.garageId, workOrderId],
    );
    if (exists) throw new Error("Auftrag bereits in der Akte – Kosten nur einmal.");
  }

  await sql(
    `insert into accident_works (
      garage_id, accident_case_id, work_order_id, work_date, description,
      parts_cost, material_cost, labor_hours, labor_rate, external_invoice,
      estimated, photo_before, photo_after
    ) values ($1,$2,$3,$4::date,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [
      session.garageId,
      caseId,
      workOrderId,
      String(formData.get("work_date") || "") || null,
      String(formData.get("description") || "").trim(),
      Number(formData.get("parts_cost") || 0),
      Number(formData.get("material_cost") || 0),
      Number(formData.get("labor_hours") || 0),
      Number(formData.get("labor_rate") || 0),
      Number(formData.get("external_invoice") || 0),
      String(formData.get("estimated") || "") === "1",
      String(formData.get("photo_before") || "") || null,
      String(formData.get("photo_after") || "") || null,
    ],
  );

  // Prep-Kosten am Bestand aus Ist-Arbeiten aktualisieren
  const caseRow = await sqlOne<{ inventory_vehicle_id: string | null }>(
    `select inventory_vehicle_id from accident_cases where id=$1 and garage_id=$2`,
    [caseId, session.garageId],
  );
  if (caseRow?.inventory_vehicle_id) {
    const works = await sql<{
      parts_cost: string;
      material_cost: string;
      labor_hours: string;
      labor_rate: string;
      external_invoice: string;
      estimated: boolean;
    }>(
      `select parts_cost, material_cost, labor_hours, labor_rate, external_invoice, estimated
       from accident_works where accident_case_id=$1 and garage_id=$2`,
      [caseId, session.garageId],
    );
    const sum = summarizeWorks(works);
    await sql(
      `update inventory_vehicles set prep_cost=$3, updated_at=now()
       where id=$1 and garage_id=$2`,
      [caseRow.inventory_vehicle_id, session.garageId, sum.actual],
    );
    await refreshDossierEconomics(session.garageId, caseRow.inventory_vehicle_id, caseId);
  }

  revalidatePath(`/unfall/${caseId}`);
  redirect(`/unfall/${caseId}`);
}

async function refreshDossierEconomics(
  garageId: string,
  inventoryId: string,
  caseId: string,
) {
  const inv = await sqlOne<{
    purchase_price: string | null;
    sale_price: string | null;
    asking_price: string | null;
  }>(`select purchase_price, sale_price, asking_price from inventory_vehicles where id=$1 and garage_id=$2`, [
    inventoryId,
    garageId,
  ]);
  const works = await sql<{
    parts_cost: string;
    material_cost: string;
    labor_hours: string;
    labor_rate: string;
    external_invoice: string;
    estimated: boolean;
  }>(
    `select parts_cost, material_cost, labor_hours, labor_rate, external_invoice, estimated
     from accident_works where accident_case_id=$1 and garage_id=$2`,
    [caseId, garageId],
  );
  const sum = summarizeWorks(works);
  const purchase = Number(inv?.purchase_price || 0);
  const asking = Number(inv?.sale_price || inv?.asking_price || 0);
  const cand = await sqlOne<{ max_buy_mid: string | null }>(
    `select max_buy_mid from purchase_candidates
     where inventory_vehicle_id=$1 and garage_id=$2 order by updated_at desc limit 1`,
    [inventoryId, garageId],
  );
  const eco = dossierEconomics({
    purchasePrice: purchase,
    actualCosts: sum.actual,
    askingPrice: asking,
    purchaseCalcMaxMid: cand?.max_buy_mid != null ? Number(cand.max_buy_mid) : null,
  });

  const existing = await sqlOne<{ id: string }>(
    `select id from sales_dossiers where inventory_vehicle_id=$1 and garage_id=$2`,
    [inventoryId, garageId],
  );
  if (existing) {
    await sql(
      `update sales_dossiers set
         purchase_price=$3, total_costs=$4, asking_price=$5,
         expected_margin=$6, cost_coverage=$7, purchase_calc_max_mid=$8, updated_at=now()
       where id=$1 and garage_id=$2`,
      [
        existing.id,
        garageId,
        purchase,
        sum.actual,
        asking,
        eco.expectedMargin,
        eco.costCoverage,
        cand?.max_buy_mid != null ? Number(cand.max_buy_mid) : null,
      ],
    );
  }
}

export async function upsertSalesDossierAction(formData: FormData) {
  const session = await requireSession();
  const inventoryId = String(formData.get("inventory_vehicle_id"));
  const caseId = String(formData.get("accident_case_id") || "") || null;
  const publicSummary = String(formData.get("public_summary") || "");
  const internalNotes = String(formData.get("internal_notes") || "") || null;

  const works = caseId
    ? await sql<{
        parts_cost: string;
        material_cost: string;
        labor_hours: string;
        labor_rate: string;
        external_invoice: string;
        estimated: boolean;
      }>(
        `select parts_cost, material_cost, labor_hours, labor_rate, external_invoice, estimated
         from accident_works where accident_case_id=$1 and garage_id=$2`,
        [caseId, session.garageId],
      )
    : [];
  const sum = summarizeWorks(works);
  const inv = await sqlOne<{
    purchase_price: string | null;
    sale_price: string | null;
    asking_price: string | null;
  }>(`select purchase_price, sale_price, asking_price from inventory_vehicles where id=$1 and garage_id=$2`, [
    inventoryId,
    session.garageId,
  ]);
  const purchase = Number(inv?.purchase_price || 0);
  const asking = Number(
    formData.get("asking_price") != null && String(formData.get("asking_price")) !== ""
      ? formData.get("asking_price")
      : inv?.sale_price || inv?.asking_price || 0,
  );
  const cand = await sqlOne<{ max_buy_mid: string | null }>(
    `select max_buy_mid from purchase_candidates
     where inventory_vehicle_id=$1 and garage_id=$2 order by updated_at desc limit 1`,
    [inventoryId, session.garageId],
  );
  const eco = dossierEconomics({
    purchasePrice: purchase,
    actualCosts: sum.actual,
    askingPrice: asking,
    purchaseCalcMaxMid: cand?.max_buy_mid != null ? Number(cand.max_buy_mid) : null,
  });

  const existing = await sqlOne<{ id: string }>(
    `select id from sales_dossiers where inventory_vehicle_id=$1 and garage_id=$2`,
    [inventoryId, session.garageId],
  );

  if (existing) {
    await sql(
      `update sales_dossiers set
         accident_case_id=$3, public_summary=$4, internal_notes=$5,
         purchase_price=$6, total_costs=$7, asking_price=$8,
         expected_margin=$9, cost_coverage=$10, purchase_calc_max_mid=$11, updated_at=now()
       where id=$1 and garage_id=$2`,
      [
        existing.id,
        session.garageId,
        caseId,
        publicSummary,
        internalNotes,
        purchase,
        sum.actual,
        asking,
        eco.expectedMargin,
        eco.costCoverage,
        cand?.max_buy_mid != null ? Number(cand.max_buy_mid) : null,
      ],
    );
    revalidatePath(`/dossier/${existing.id}`);
    redirect(`/dossier/${existing.id}`);
  }

  const row = await sqlOne<{ id: string }>(
    `insert into sales_dossiers (
      garage_id, inventory_vehicle_id, accident_case_id, public_summary, internal_notes,
      purchase_price, total_costs, asking_price, expected_margin, cost_coverage,
      purchase_calc_max_mid, status
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'entwurf') returning id`,
    [
      session.garageId,
      inventoryId,
      caseId,
      publicSummary,
      internalNotes,
      purchase,
      sum.actual,
      asking,
      eco.expectedMargin,
      eco.costCoverage,
      cand?.max_buy_mid != null ? Number(cand.max_buy_mid) : null,
    ],
  );
  redirect(`/dossier/${row!.id}`);
}

export async function approveSalesDossierAction(formData: FormData) {
  const session = await requireSession();
  const dossierId = String(formData.get("dossier_id"));
  const d = await sqlOne<{
    id: string;
    inventory_vehicle_id: string;
    public_summary: string | null;
    asking_price: string | null;
    purchase_price: string | null;
    total_costs: string | null;
    expected_margin: string | null;
  }>(`select * from sales_dossiers where id=$1 and garage_id=$2`, [
    dossierId,
    session.garageId,
  ]);
  if (!d) throw new Error("Dossier nicht gefunden.");

  const version = [
    d.public_summary || "",
    "",
    "(Freigegebene Fassung – ohne interne Kosten/Margen)",
  ].join("\n");

  await sql(
    `update sales_dossiers set
       status='freigegeben',
       approved_version=$3,
       approved_at=now(),
       updated_at=now()
     where id=$1 and garage_id=$2`,
    [dossierId, session.garageId, version],
  );
  revalidatePath(`/dossier/${dossierId}`);
  redirect(`/dossier/${dossierId}?ok=freigegeben`);
}

export async function attachDossierToSalesOfferAction(formData: FormData) {
  const session = await requireSession();
  const dossierId = String(formData.get("dossier_id"));
  const d = await sqlOne<{
    id: string;
    inventory_vehicle_id: string;
    asking_price: string | null;
    approved_version: string | null;
    status: string;
    public_summary: string | null;
  }>(`select * from sales_dossiers where id=$1 and garage_id=$2`, [
    dossierId,
    session.garageId,
  ]);
  if (!d) throw new Error("Dossier nicht gefunden.");
  if (d.status !== "freigegeben" && !d.approved_version) {
    throw new Error("Zuerst Verkaufsdossier freigeben.");
  }

  const garage = await getGarage(session);
  const salePrice = Number(d.asking_price || 0);
  const vatRate = Number(garage.default_vat_rate);
  const { vat_total, total } = computeSaleTotals(salePrice, vatRate, "normal");

  const numRows = await sql<{
    sales_offer_prefix: string;
    next_sales_offer_number: number;
  }>(
    `update garages
     set next_sales_offer_number = next_sales_offer_number + 1
     where id = $1
     returning sales_offer_prefix, next_sales_offer_number - 1 as next_sales_offer_number`,
    [session.garageId],
  );
  const number = `${numRows[0].sales_offer_prefix}-${String(numRows[0].next_sales_offer_number).padStart(4, "0")}`;

  const vehicle = await sqlOne<{ make: string; model: string }>(
    `select make, model from inventory_vehicles where id=$1 and garage_id=$2`,
    [d.inventory_vehicle_id, session.garageId],
  );

  const offer = await sqlOne<{ id: string }>(
    `insert into sales_offers (
      garage_id, inventory_vehicle_id, number, status, title,
      sale_price, vat_rate, vat_total, total, tax_regime, notes, offer_date, valid_until
    ) values (
      $1,$2,$3,'offen',$4,$5,$6,$7,$8,'normal',$9, current_date, current_date + 14
    ) returning id`,
    [
      session.garageId,
      d.inventory_vehicle_id,
      number,
      `Verkaufsofferte ${vehicle?.make || ""} ${vehicle?.model || ""}`.trim(),
      salePrice,
      vatRate,
      vat_total,
      total,
      d.approved_version || d.public_summary,
    ],
  );

  await sql(
    `update sales_dossiers set
       status='an_offerte', sales_offer_id=$3, updated_at=now()
     where id=$1 and garage_id=$2`,
    [dossierId, session.garageId, offer!.id],
  );

  revalidatePath(`/dossier/${dossierId}`);
  redirect(`/bestand/verkaufsofferten/${offer!.id}`);
}

export { workLineTotal };
