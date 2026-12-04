"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "../auth";
import { sql, sqlOne } from "../db";
import { normalizeEmail, phonesMatch } from "../phone";

export async function publicCheckinAction(formData: FormData) {
  const token = String(formData.get("token") || "");
  const tok = await sqlOne<{ id: string; garage_id: string; active: boolean }>(
    `select id, garage_id, active from checkin_tokens where token=$1`,
    [token],
  );
  if (!tok?.active) throw new Error("Anmeldung ungültig oder abgelaufen.");

  const phone = String(formData.get("phone") || "").trim();
  const email = String(formData.get("email") || "").trim();
  if (!phone && !email) throw new Error("Telefon oder E-Mail nötig.");

  const firstName = String(formData.get("first_name") || "").trim() || null;
  const lastName = String(formData.get("last_name") || "").trim() || null;
  const plate = String(formData.get("plate") || "").trim() || null;
  const visitReason = String(formData.get("visit_reason") || "").trim() || null;

  const customers = await sql<{
    id: string;
    phone: string | null;
    email: string | null;
  }>(`select id, phone, email from customers where garage_id=$1`, [tok.garage_id]);

  let duplicateOf: string | null = null;
  let duplicateNote: string | null = null;
  const nEmail = normalizeEmail(email);
  for (const c of customers) {
    const samePhone = phonesMatch(phone, c.phone);
    const sameEmail = !!nEmail && normalizeEmail(c.email) === nEmail;
    if (samePhone && sameEmail) {
      duplicateOf = c.id;
      duplicateNote = "Telefon und E-Mail stimmen mit bestehendem Kunden überein.";
      break;
    }
    if (samePhone && nEmail && normalizeEmail(c.email) !== nEmail) {
      duplicateOf = c.id;
      duplicateNote =
        "Gleiche Telefonnummer, andere E-Mail – manuelle Zuordnung nötig (kein Auto-Merge).";
      break;
    }
    if (!samePhone && sameEmail) {
      duplicateOf = c.id;
      duplicateNote = "Gleiche E-Mail, anderes Telefon – bitte prüfen.";
      break;
    }
  }

  await sql(
    `insert into checkins (
      garage_id, token_id, first_name, last_name, phone, email, plate, visit_reason,
      status, duplicate_of_customer_id, duplicate_note
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,'neu',$9,$10)`,
    [
      tok.garage_id,
      tok.id,
      firstName,
      lastName,
      phone || null,
      email || null,
      plate,
      visitReason,
      duplicateOf,
      duplicateNote,
    ],
  );

  redirect(`/checkin/${token}?ok=1`);
}

export async function assignCheckinAction(formData: FormData) {
  const session = await requireSession();
  const checkinId = String(formData.get("checkin_id"));
  const mode = String(formData.get("mode"));
  const customerId = String(formData.get("customer_id") || "");

  const checkin = await sqlOne<{
    id: string;
    first_name: string | null;
    last_name: string | null;
    phone: string | null;
    email: string | null;
    duplicate_of_customer_id: string | null;
  }>(`select * from checkins where id=$1 and garage_id=$2`, [
    checkinId,
    session.garageId,
  ]);
  if (!checkin) throw new Error("Anmeldung nicht gefunden.");

  if (mode === "reject") {
    await sql(
      `update checkins set status='abgewiesen', assigned_at=now() where id=$1 and garage_id=$2`,
      [checkinId, session.garageId],
    );
    revalidatePath("/anmeldungen");
    redirect("/anmeldungen");
  }

  if (mode === "existing" && customerId) {
    await sql(
      `update checkins set status='zugeordnet', customer_id=$3, assigned_at=now()
       where id=$1 and garage_id=$2`,
      [checkinId, session.garageId, customerId],
    );
    revalidatePath("/anmeldungen");
    redirect(`/kunden/${customerId}`);
  }

  if (mode === "merge_email" && (customerId || checkin.duplicate_of_customer_id)) {
    const cid = customerId || checkin.duplicate_of_customer_id!;
    const existing = await sqlOne<{ email: string | null }>(
      `select email from customers where id=$1 and garage_id=$2`,
      [cid, session.garageId],
    );
    if (checkin.email && existing && !existing.email) {
      await sql(`update customers set email=$3 where id=$1 and garage_id=$2`, [
        cid,
        session.garageId,
        checkin.email,
      ]);
    } else if (checkin.email && existing?.email && existing.email !== checkin.email) {
      await sql(
        `update customers set notes = coalesce(notes,'') || E'\n[Zusatz-E-Mail aus Anmeldung: ' || $3 || ']'
         where id=$1 and garage_id=$2`,
        [cid, session.garageId, checkin.email],
      );
    }
    await sql(
      `update checkins set status='zugeordnet', customer_id=$3, assigned_at=now()
       where id=$1 and garage_id=$2`,
      [checkinId, session.garageId, cid],
    );
    revalidatePath("/anmeldungen");
    redirect(`/kunden/${cid}`);
  }

  if (mode === "new_contact") {
    const row = await sqlOne<{ id: string }>(
      `insert into customers (
        garage_id, customer_type, first_name, last_name, phone, email, source, notes
      ) values ($1,'privat',$2,$3,$4,$5,'qr_anmeldung',$6) returning id`,
      [
        session.garageId,
        checkin.first_name,
        checkin.last_name,
        checkin.phone,
        checkin.email,
        "Aus QR-Anmeldung – Historie der Anmeldung bleibt erhalten.",
      ],
    );
    await sql(
      `update checkins set status='zugeordnet', customer_id=$3, assigned_at=now()
       where id=$1 and garage_id=$2`,
      [checkinId, session.garageId, row!.id],
    );
    revalidatePath("/anmeldungen");
    redirect(`/kunden/${row!.id}`);
  }

  redirect("/anmeldungen");
}
