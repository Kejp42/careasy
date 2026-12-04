"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { writeAudit } from "../audit";
import { requireSession } from "../auth";
import { sql, sqlOne } from "../db";

function requireAdmin(role: string) {
  if (role !== "admin" && role !== "werkstattleitung") {
    throw new Error("Keine Berechtigung für Einstellungen.");
  }
}

export async function updateGarageProfileAction(formData: FormData) {
  const session = await requireSession();
  requireAdmin(session.role);
  const before = await sqlOne(`select * from garages where id = $1`, [session.garageId]);
  const fields = {
    name: String(formData.get("name") || ""),
    legal_name: String(formData.get("legal_name") || ""),
    street: String(formData.get("street") || ""),
    zip: String(formData.get("zip") || ""),
    city: String(formData.get("city") || ""),
    phone: String(formData.get("phone") || "") || null,
    email: String(formData.get("email") || "") || null,
    website: String(formData.get("website") || "") || null,
    mwst_number: String(formData.get("mwst_number") || "") || null,
    logo_url: String(formData.get("logo_url") || "") || null,
    opening_hours: String(formData.get("opening_hours") || "") || null,
    short_intro: String(formData.get("short_intro") || "") || null,
    services_text: String(formData.get("services_text") || "") || null,
    signature_mail: String(formData.get("signature_mail") || "") || null,
    signature_sms: String(formData.get("signature_sms") || "") || null,
    payment_terms_days: Number(formData.get("payment_terms_days") || 30),
  };
  await sql(
    `update garages set
      name=$2, legal_name=$3, street=$4, zip=$5, city=$6, phone=$7, email=$8,
      website=$9, mwst_number=$10, logo_url=$11, opening_hours=$12, short_intro=$13,
      services_text=$14, signature_mail=$15, signature_sms=$16, payment_terms_days=$17,
      updated_at=now()
     where id=$1`,
    [
      session.garageId,
      fields.name,
      fields.legal_name,
      fields.street,
      fields.zip,
      fields.city,
      fields.phone,
      fields.email,
      fields.website,
      fields.mwst_number,
      fields.logo_url,
      fields.opening_hours,
      fields.short_intro,
      fields.services_text,
      fields.signature_mail,
      fields.signature_sms,
      fields.payment_terms_days,
    ],
  );
  await writeAudit({
    garageId: session.garageId,
    actorUserId: session.userId,
    actorName: session.fullName,
    action: "update_profile",
    entityType: "garage",
    entityId: session.garageId,
    before,
    after: fields,
  });
  revalidatePath("/einstellungen");
  redirect("/einstellungen?tab=garage&ok=1");
}

export async function upsertBankAccountAction(formData: FormData) {
  const session = await requireSession();
  requireAdmin(session.role);
  const id = String(formData.get("bank_account_id") || "");
  const payload = {
    label: String(formData.get("label") || ""),
    bank_name: String(formData.get("bank_name") || "") || null,
    iban: String(formData.get("iban") || "").replace(/\s+/g, ""),
    qr_iban: String(formData.get("qr_iban") || "").replace(/\s+/g, "") || null,
    reference_type: String(formData.get("reference_type") || "qrr"),
    payment_terms_days: Number(formData.get("payment_terms_days") || 30),
    is_default: String(formData.get("is_default") || "") === "1",
    approved: String(formData.get("approved") || "") === "1",
  };
  if (!payload.iban || !payload.label) throw new Error("Label und IBAN nötig.");

  if (id) {
    const before = await sqlOne(
      `select * from bank_accounts where id=$1 and garage_id=$2`,
      [id, session.garageId],
    );
    await sql(
      `update bank_accounts set
        label=$3, bank_name=$4, iban=$5, qr_iban=$6, reference_type=$7,
        payment_terms_days=$8, is_default=$9, approved=$10, updated_at=now()
       where id=$1 and garage_id=$2`,
      [
        id,
        session.garageId,
        payload.label,
        payload.bank_name,
        payload.iban,
        payload.qr_iban || payload.iban,
        payload.reference_type,
        payload.payment_terms_days,
        payload.is_default,
        payload.approved,
      ],
    );
    if (payload.is_default) {
      await sql(
        `update bank_accounts set is_default=false where garage_id=$1 and id<>$2`,
        [session.garageId, id],
      );
      await sql(
        `update garages set iban=$2, bank_name=$3, payment_terms_days=$4, qr_reference_type=$5, updated_at=now()
         where id=$1`,
        [
          session.garageId,
          payload.iban,
          payload.bank_name,
          payload.payment_terms_days,
          payload.reference_type,
        ],
      );
    }
    await writeAudit({
      garageId: session.garageId,
      actorUserId: session.userId,
      actorName: session.fullName,
      action: "update_bank",
      entityType: "bank_account",
      entityId: id,
      before,
      after: payload,
    });
  } else {
    const row = await sqlOne<{ id: string }>(
      `insert into bank_accounts (
        garage_id, label, bank_name, iban, qr_iban, reference_type, payment_terms_days, is_default, approved
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [
        session.garageId,
        payload.label,
        payload.bank_name,
        payload.iban,
        payload.qr_iban || payload.iban,
        payload.reference_type,
        payload.payment_terms_days,
        payload.is_default,
        payload.approved,
      ],
    );
    if (payload.is_default && row) {
      await sql(
        `update bank_accounts set is_default=false where garage_id=$1 and id<>$2`,
        [session.garageId, row.id],
      );
    }
    await writeAudit({
      garageId: session.garageId,
      actorUserId: session.userId,
      actorName: session.fullName,
      action: "create_bank",
      entityType: "bank_account",
      entityId: row?.id,
      after: payload,
    });
  }
  revalidatePath("/einstellungen");
  redirect("/einstellungen?tab=bank&ok=1");
}

export async function updateNumberSeriesAction(formData: FormData) {
  const session = await requireSession();
  requireAdmin(session.role);
  const id = String(formData.get("series_id"));
  const prefix = String(formData.get("prefix") || "");
  const nextNumber = Number(formData.get("next_number") || 1);
  const before = await sqlOne(
    `select * from number_series where id=$1 and garage_id=$2`,
    [id, session.garageId],
  );
  await sql(
    `update number_series set prefix=$3, next_number=$4, updated_at=now()
     where id=$1 and garage_id=$2`,
    [id, session.garageId, prefix, nextNumber],
  );
  // Sync legacy garage counters for offer/invoice
  const code = String((before as { code?: string } | null)?.code || "");
  if (code === "offer") {
    await sql(
      `update garages set offer_prefix=$2, next_offer_number=$3 where id=$1`,
      [session.garageId, prefix, nextNumber],
    );
  }
  if (code === "invoice") {
    await sql(
      `update garages set invoice_prefix=$2, next_invoice_number=$3 where id=$1`,
      [session.garageId, prefix, nextNumber],
    );
  }
  await writeAudit({
    garageId: session.garageId,
    actorUserId: session.userId,
    actorName: session.fullName,
    action: "update_number_series",
    entityType: "number_series",
    entityId: id,
    before,
    after: { prefix, nextNumber },
  });
  revalidatePath("/einstellungen");
  redirect("/einstellungen?tab=katalog&ok=1");
}

export async function upsertPriceTemplateAction(formData: FormData) {
  const session = await requireSession();
  requireAdmin(session.role);
  const id = String(formData.get("template_id") || "");
  const code = String(formData.get("code") || "").trim();
  const name = String(formData.get("name") || "").trim();
  const guideline = formData.get("guideline_price")
    ? Number(formData.get("guideline_price"))
    : null;
  const notes = String(formData.get("notes") || "") || null;
  if (!code || !name) throw new Error("Code und Name nötig.");

  if (id) {
    const before = await sqlOne(
      `select * from price_templates where id=$1 and garage_id=$2`,
      [id, session.garageId],
    );
    await sql(
      `update price_templates set name=$3, guideline_price=$4, notes=$5, description=$6, active=true
       where id=$1 and garage_id=$2`,
      [
        id,
        session.garageId,
        name,
        guideline,
        notes,
        String(formData.get("description") || "") || null,
      ],
    );
    await writeAudit({
      garageId: session.garageId,
      actorUserId: session.userId,
      actorName: session.fullName,
      action: "update_price_template",
      entityType: "price_template",
      entityId: id,
      before,
      after: { name, guideline, notes },
    });
  } else {
    await sql(
      `insert into price_templates (garage_id, code, name, guideline_price, notes, description, active)
       values ($1,$2,$3,$4,$5,$6,true)`,
      [
        session.garageId,
        code,
        name,
        guideline,
        notes,
        String(formData.get("description") || "") || null,
      ],
    );
  }
  revalidatePath("/einstellungen");
  revalidatePath("/offerten/vorlagen");
  redirect("/einstellungen?tab=katalog&ok=1");
}

export async function upsertMessageTemplateAction(formData: FormData) {
  const session = await requireSession();
  requireAdmin(session.role);
  const id = String(formData.get("template_id") || "");
  const channel = String(formData.get("channel") || "sms");
  const code = String(formData.get("code") || "");
  const name = String(formData.get("name") || "");
  const subject = String(formData.get("subject") || "") || null;
  const body = String(formData.get("body") || "");
  if (id) {
    await sql(
      `update message_templates set name=$3, subject=$4, body=$5, updated_at=now()
       where id=$1 and garage_id=$2`,
      [id, session.garageId, name, subject, body],
    );
  } else {
    await sql(
      `insert into message_templates (garage_id, channel, code, name, subject, body)
       values ($1,$2,$3,$4,$5,$6)`,
      [session.garageId, channel, code, name, subject, body],
    );
  }
  // Sync classic SMS table when channel=sms
  if (channel === "sms") {
    await sql(
      `insert into sms_templates (garage_id, code, name, body)
       values ($1,$2,$3,$4)
       on conflict (garage_id, code) do update set name=excluded.name, body=excluded.body`,
      [session.garageId, code, name, body],
    );
  }
  revalidatePath("/einstellungen");
  redirect("/einstellungen?tab=texte&ok=1");
}

export async function upsertEmployeeAction(formData: FormData) {
  const session = await requireSession();
  requireAdmin(session.role);
  const id = String(formData.get("employee_id") || "");
  const fullName = String(formData.get("full_name") || "");
  const roleTitle = String(formData.get("role_title") || "") || null;
  const quals = String(formData.get("qualifications") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const workStart = String(formData.get("work_start") || "07:30");
  const workEnd = String(formData.get("work_end") || "17:00");
  const workDays = String(formData.get("work_days") || "1,2,3,4,5");
  const active = String(formData.get("active") || "") === "1";

  if (id) {
    const before = await sqlOne(
      `select * from employees where id=$1 and garage_id=$2`,
      [id, session.garageId],
    );
    await sql(
      `update employees set
        full_name=$3, role_title=$4, qualifications=$5, work_start=$6::time, work_end=$7::time,
        work_days=$8, active=$9, updated_at=now()
       where id=$1 and garage_id=$2`,
      [
        id,
        session.garageId,
        fullName,
        roleTitle,
        quals,
        workStart,
        workEnd,
        workDays,
        active,
      ],
    );
    // Betroffene Termine bei Verfügbarkeitsänderung
    const affected = await sql<{ id: string; title: string; starts_at: string }>(
      `select id, title, starts_at::text from appointments
       where garage_id=$1 and employee_id=$2
         and starts_at > now()
       order by starts_at limit 20`,
      [session.garageId, id],
    );
    await writeAudit({
      garageId: session.garageId,
      actorUserId: session.userId,
      actorName: session.fullName,
      action: "update_employee",
      entityType: "employee",
      entityId: id,
      before,
      after: { fullName, workStart, workEnd, workDays, active, affected },
    });
    revalidatePath("/einstellungen");
    redirect(
      `/einstellungen?tab=team&ok=1&affected=${encodeURIComponent(String(affected.length))}`,
    );
  }

  await sql(
    `insert into employees (
      garage_id, full_name, role_title, qualifications, work_start, work_end, work_days, active
    ) values ($1,$2,$3,$4,$5::time,$6::time,$7,$8)`,
    [session.garageId, fullName, roleTitle, quals, workStart, workEnd, workDays, active],
  );
  revalidatePath("/einstellungen");
  redirect("/einstellungen?tab=team&ok=1");
}

export async function upsertAbsenceAction(formData: FormData) {
  const session = await requireSession();
  requireAdmin(session.role);
  const employeeId = String(formData.get("employee_id"));
  const starts = String(formData.get("starts_at"));
  const ends = String(formData.get("ends_at"));
  const reason = String(formData.get("reason") || "") || null;
  await sql(
    `insert into absences (garage_id, employee_id, starts_at, ends_at, reason)
     values ($1,$2, ($3::timestamp at time zone 'Europe/Zurich'), ($4::timestamp at time zone 'Europe/Zurich'), $5)`,
    [session.garageId, employeeId, starts.replace("T", " "), ends.replace("T", " "), reason],
  );
  const affected = await sql<{ id: string; title: string }>(
    `select id, title from appointments
     where garage_id=$1 and employee_id=$2
       and starts_at < ($4::timestamp at time zone 'Europe/Zurich')
       and ends_at > ($3::timestamp at time zone 'Europe/Zurich')`,
    [session.garageId, employeeId, starts.replace("T", " "), ends.replace("T", " ")],
  );
  await writeAudit({
    garageId: session.garageId,
    actorUserId: session.userId,
    actorName: session.fullName,
    action: "create_absence",
    entityType: "absence",
    entityId: employeeId,
    after: { starts, ends, reason, affected },
  });
  revalidatePath("/einstellungen");
  revalidatePath("/kalender");
  redirect(
    `/einstellungen?tab=team&ok=1&affected=${encodeURIComponent(String(affected.length))}`,
  );
}

export async function upsertResourceAction(formData: FormData) {
  const session = await requireSession();
  requireAdmin(session.role);
  const id = String(formData.get("resource_id") || "");
  const name = String(formData.get("name") || "");
  const resourceType = String(formData.get("resource_type") || "sonstig");
  const active = String(formData.get("active") || "") === "1";
  const notes = String(formData.get("notes") || "") || null;
  if (id) {
    await sql(
      `update resources set name=$3, resource_type=$4, active=$5, notes=$6, updated_at=now()
       where id=$1 and garage_id=$2`,
      [id, session.garageId, name, resourceType, active, notes],
    );
  } else {
    await sql(
      `insert into resources (garage_id, name, resource_type, active, notes)
       values ($1,$2,$3,$4,$5)`,
      [session.garageId, name, resourceType, active, notes],
    );
  }
  revalidatePath("/einstellungen");
  revalidatePath("/kalender");
  redirect("/einstellungen?tab=team&ok=1");
}
