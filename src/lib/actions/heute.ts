"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "../auth";
import { sql, sqlOne } from "../db";
import { logTestSms, previewPickupSms } from "../sms";

export async function checkInCustomerAction(formData: FormData) {
  const session = await requireSession();
  const appointmentId = String(formData.get("appointment_id") || "");
  const workOrderId = String(formData.get("work_order_id") || "");

  if (appointmentId) {
    await sql(
      `update appointments set notes = coalesce(notes,'') || E'\n[Angemeldet ' || to_char(now() at time zone 'Europe/Zurich','DD.MM.YYYY HH24:MI') || ']'
       where id=$1 and garage_id=$2`,
      [appointmentId, session.garageId],
    );
  }
  if (workOrderId) {
    await sql(
      `update work_orders set status='fahrzeug_da' where id=$1 and garage_id=$2 and status='geplant'`,
      [workOrderId, session.garageId],
    );
  }
  revalidatePath("/heute");
  redirect(workOrderId ? `/auftraege/${workOrderId}` : "/heute?ok=angemeldet");
}

export async function acceptVehicleAction(formData: FormData) {
  const session = await requireSession();
  const workOrderId = String(formData.get("work_order_id"));
  await sql(
    `update work_orders set status='in_arbeit' where id=$1 and garage_id=$2`,
    [workOrderId, session.garageId],
  );
  revalidatePath("/heute");
  redirect(`/auftraege/${workOrderId}?ok=angenommen`);
}

export async function rescheduleAppointmentAction(formData: FormData) {
  const session = await requireSession();
  const appointmentId = String(formData.get("appointment_id"));
  const date = String(formData.get("date"));
  const time = String(formData.get("time") || "09:00");
  const durationMin = Number(formData.get("duration_min") || 60);

  const appt = await sqlOne<{ starts_at: string; ends_at: string }>(
    `select starts_at::text, ends_at::text from appointments where id=$1 and garage_id=$2`,
    [appointmentId, session.garageId],
  );
  if (!appt) throw new Error("Termin nicht gefunden.");

  const startsLocal = `${date}T${time}:00`;
  const row = await sqlOne<{ starts_at: string; ends_at: string }>(
    `select
       ($1::timestamp at time zone 'Europe/Zurich') as starts_at,
       ($1::timestamp at time zone 'Europe/Zurich') + ($2 || ' minutes')::interval as ends_at`,
    [startsLocal, String(durationMin)],
  );

  await sql(
    `update appointments set
       rescheduled_from = starts_at,
       starts_at = $3,
       ends_at = $4,
       needs_reminder = true
     where id=$1 and garage_id=$2`,
    [appointmentId, session.garageId, row!.starts_at, row!.ends_at],
  );
  revalidatePath("/heute");
  revalidatePath("/kalender");
  redirect("/heute?ok=verschoben");
}

export async function followUpOfferAction(formData: FormData) {
  const session = await requireSession();
  const offerId = String(formData.get("offer_id"));
  // Mark follow-up via notes; CRM interaction optional
  await sql(
    `update offers set notes = coalesce(notes,'') || E'\n[Nachgefasst ' || to_char(now() at time zone 'Europe/Zurich','DD.MM.YYYY HH24:MI') || ' durch ' || $3 || ']'
     where id=$1 and garage_id=$2`,
    [offerId, session.garageId, session.fullName],
  );
  revalidatePath("/heute");
  redirect(`/offerten/${offerId}?ok=nachgefasst`);
}

export async function quickPickupSmsAction(formData: FormData) {
  const session = await requireSession();
  const workOrderId = String(formData.get("work_order_id"));
  const preview = await previewPickupSms(session.garageId, workOrderId);
  await logTestSms({
    garageId: session.garageId,
    workOrderId,
    toPhone: preview.toPhone,
    body: preview.body,
  });
  revalidatePath("/heute");
  redirect(`/auftraege/${workOrderId}?sms=ok`);
}
