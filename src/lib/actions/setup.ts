"use server";

import { redirect } from "next/navigation";
import { hashPassword, login } from "../auth";
import { countUsers, sql, sqlOne } from "../db";

export async function setupAdminAction(formData: FormData) {
  const existing = await countUsers();
  if (existing > 0) {
    redirect("/login?error=" + encodeURIComponent("Setup ist bereits abgeschlossen."));
  }

  const garageName = String(formData.get("garage_name") || "").trim();
  const email = String(formData.get("email") || "")
    .toLowerCase()
    .trim();
  const fullName = String(formData.get("full_name") || "").trim();
  const password = String(formData.get("password") || "");
  const passwordConfirm = String(formData.get("password_confirm") || "");

  if (!garageName || !email || !fullName || password.length < 10) {
    redirect(
      "/setup?error=" +
        encodeURIComponent(
          "Bitte Garage, Name, E-Mail und Passwort (min. 10 Zeichen) ausfüllen.",
        ),
    );
  }
  if (password !== passwordConfirm) {
    redirect(
      "/setup?error=" + encodeURIComponent("Passwörter stimmen nicht überein."),
    );
  }

  const passwordHash = await hashPassword(password);
  const garage = await sqlOne<{ id: string }>(
    `insert into garages (
       name, legal_name, street, zip, city, country, phone, email, iban,
       invoice_prefix, offer_prefix, next_invoice_number, next_offer_number, default_vat_rate
     ) values ($1,$2,'','','','CH','',$3,'',$4,'RE','OF',1,1,8.10)
     returning id`,
    [garageName, garageName, email, "CH0000000000000000000"],
  );
  if (!garage) {
    redirect("/setup?error=" + encodeURIComponent("Garage konnte nicht angelegt werden."));
  }

  const user = await sqlOne<{ id: string }>(
    `insert into users (email, password_hash, full_name)
     values ($1,$2,$3) returning id`,
    [email, passwordHash, fullName],
  );
  if (!user) {
    redirect("/setup?error=" + encodeURIComponent("Benutzer konnte nicht angelegt werden."));
  }

  await sql(
    `insert into garage_memberships (garage_id, user_id, role)
     values ($1,$2,'admin')`,
    [garage.id, user.id],
  );
  await sql(
    `insert into ai_settings (garage_id, enabled, provider)
     values ($1, false, 'xai')
     on conflict (garage_id) do nothing`,
    [garage.id],
  );

  const result = await login(email, password);
  if (!result.ok) {
    redirect("/login?error=" + encodeURIComponent(result.error));
  }
  redirect("/heute");
}
