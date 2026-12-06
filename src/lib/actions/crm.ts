"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as XLSX from "xlsx";
import { requireSession } from "../auth";
import {
  buildAcquisitionMail,
  leadDisplayName,
  mapExcelRow,
  normalizeEmail,
  type ImportPreviewRow,
} from "../crm";
import { sql, sqlOne } from "../db";
import { getGarage, nextDocumentNumber } from "../garage";

async function assertLead(garageId: string, leadId: string) {
  const lead = await sqlOne<Record<string, unknown>>(
    `select * from crm_leads where id = $1 and garage_id = $2`,
    [leadId, garageId],
  );
  if (!lead) throw new Error("Lead nicht gefunden.");
  return lead;
}

export async function previewImportAction(formData: FormData) {
  const session = await requireSession();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    redirect("/crm/import?error=" + encodeURIComponent("Bitte eine Excel-/CSV-Datei wählen."));
  }
  const sourceDefault = String(formData.get("source_default") || "Excel-Import");
  const priorityDefault = String(formData.get("priority_default") || "mittel");

  const buf = Buffer.from(await file.arrayBuffer());
  const wb = XLSX.read(buf, { type: "buffer" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  const existingLeads = await sql<{
    email: string | null;
    company_name: string | null;
  }>(`select email, company_name from crm_leads where garage_id = $1`, [
    session.garageId,
  ]);
  const existingCustomers = await sql<{
    email: string | null;
    company_name: string | null;
  }>(`select email, company_name from customers where garage_id = $1`, [
    session.garageId,
  ]);

  const emails = new Set(
    [...existingLeads, ...existingCustomers]
      .map((r) => normalizeEmail(r.email))
      .filter(Boolean),
  );
  const companies = new Set(
    [...existingLeads, ...existingCustomers]
      .map((r) => (r.company_name || "").trim().toLowerCase())
      .filter(Boolean),
  );

  const preview: ImportPreviewRow[] = rawRows.map((raw, idx) => {
    const mapped = mapExcelRow(raw);
    mapped.source = mapped.source || sourceDefault;
    mapped.priority = mapped.priority || priorityDefault;
    const email = normalizeEmail(mapped.email);
    const company = (mapped.company_name || "").trim().toLowerCase();
    let duplicate = false;
    let duplicateReason = "";
    if (email && emails.has(email)) {
      duplicate = true;
      duplicateReason = "E-Mail bereits vorhanden";
    } else if (company && companies.has(company)) {
      duplicate = true;
      duplicateReason = "Firma bereits vorhanden";
    }
    return {
      ...mapped,
      rowIndex: idx,
      duplicate,
      duplicateReason,
      selected: !duplicate,
    };
  });

  // Store preview in a temporary batch row as JSON via notes-less approach:
  // Use import batch with filename and pass preview via redirect query is too large.
  // Persist preview rows into a staging approach: create batch + return id, store in crm_import_batches with serialized preview in a side table.
  // Simpler: write to crm_mail_log-like staging using import_batches + lead inserts only on confirm.
  // We'll encode preview in DB table crm_import_batches via a JSON text column — add if missing through runtime update.

  const batch = await sqlOne<{ id: string }>(
    `insert into crm_import_batches (garage_id, filename, source_default, priority_default, row_count)
     values ($1,$2,$3,$4,$5) returning id`,
    [session.garageId, file.name, sourceDefault, priorityDefault, preview.length],
  );

  const { writeFile } = await import("node:fs/promises");
  const { ensureImportsDir, resolveImportBatchPath } = await import(
    "../safe-import-path"
  );
  await ensureImportsDir();
  await writeFile(
    resolveImportBatchPath(batch!.id),
    JSON.stringify({ preview, sourceDefault, priorityDefault }),
  );

  redirect(`/crm/import?batch=${batch!.id}`);
}

export async function confirmImportAction(formData: FormData) {
  const session = await requireSession();
  const batchId = String(formData.get("batch_id") || "");
  const owned = await sqlOne<{ id: string }>(
    `select id from crm_import_batches where id = $1 and garage_id = $2`,
    [batchId, session.garageId],
  );
  if (!owned) {
    redirect(
      "/crm/import?error=" + encodeURIComponent("Import-Batch nicht gefunden."),
    );
  }
  const { readFile } = await import("node:fs/promises");
  const { resolveImportBatchPath } = await import("../safe-import-path");
  let raw: string;
  try {
    raw = await readFile(resolveImportBatchPath(batchId), "utf8");
  } catch {
    redirect(
      "/crm/import?error=" +
        encodeURIComponent("Import-Datei fehlt oder ist ungültig."),
    );
    return;
  }
  const parsed = JSON.parse(raw) as {
    preview: ImportPreviewRow[];
    sourceDefault: string;
    priorityDefault: string;
  };

  let imported = 0;
  let skipped = 0;
  for (const row of parsed.preview) {
    const selected = formData.get(`row_${row.rowIndex}`) === "on";
    if (!selected) {
      skipped += 1;
      continue;
    }
    const leadType = row.company_name ? "firma" : "privat";
    await sql(
      `insert into crm_leads (
        garage_id, lead_type, company_name, first_name, last_name, email, phone,
        source, status, conversation_status, industry, need_hint, priority,
        street, zip, city, contact_role, import_batch_id
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,'neu','neu',$9,$10,$11,$12,$13,$14,$15,$16)`,
      [
        session.garageId,
        leadType,
        row.company_name || null,
        row.first_name || null,
        row.last_name || null,
        row.email || null,
        row.phone || null,
        row.source || parsed.sourceDefault,
        row.industry || null,
        row.need_hint || null,
        row.priority || parsed.priorityDefault,
        row.street || null,
        row.zip || null,
        row.city || null,
        row.contact_role || null,
        batchId,
      ],
    );
    imported += 1;
  }

  await sql(
    `update crm_import_batches
     set imported_count = $3, skipped_count = $4
     where id = $1 and garage_id = $2`,
    [batchId, session.garageId, imported, skipped],
  );

  revalidatePath("/crm");
  redirect(`/crm?imported=${imported}&skipped=${skipped}`);
}

export async function createMailDraftAction(formData: FormData) {
  const session = await requireSession();
  const leadId = String(formData.get("lead_id"));
  const lead = await assertLead(session.garageId, leadId);
  const garage = await getGarage(session);
  const draft = buildAcquisitionMail({
    garageName: garage.legal_name,
    leadName: leadDisplayName(lead as never),
    contactFirst: lead.first_name as string | null,
    contactLast: lead.last_name as string | null,
    industry: (lead.industry as string) || String(formData.get("industry") || ""),
    needHint: (lead.need_hint as string) || String(formData.get("need_hint") || ""),
  });
  const subject = String(formData.get("subject") || draft.subject);
  const body = String(formData.get("body") || draft.body);

  const row = await sqlOne<{ id: string }>(
    `insert into crm_mail_drafts (
      garage_id, lead_id, subject, body, industry, need_hint, status
    ) values ($1,$2,$3,$4,$5,$6,'entwurf') returning id`,
    [
      session.garageId,
      leadId,
      subject,
      body,
      formData.get("industry") || lead.industry || null,
      formData.get("need_hint") || lead.need_hint || null,
    ],
  );
  await sql(
    `update crm_leads set conversation_status = 'entwurf', status = 'entwurf', updated_at = now()
     where id = $1 and garage_id = $2`,
    [leadId, session.garageId],
  );
  const from = safeFrom(formData.get("from"));
  revalidatePath(`/crm/leads/${leadId}`);
  redirect(
    `/crm/leads/${leadId}?draft=${row!.id}${from ? `&from=${encodeURIComponent(from)}` : ""}`,
  );
}

function safeFrom(raw: FormDataEntryValue | null): string {
  const v = String(raw || "");
  return v.startsWith("/") ? v : "";
}

export async function reviewMailDraftAction(formData: FormData) {
  const session = await requireSession();
  const draftId = String(formData.get("draft_id"));
  const leadId = String(formData.get("lead_id"));
  const from = safeFrom(formData.get("from"));
  await sql(
    `update crm_mail_drafts
     set status = 'geprueft', reviewed_by = $3, reviewed_at = now(),
         subject = $4, body = $5
     where id = $1 and garage_id = $2`,
    [
      draftId,
      session.garageId,
      session.fullName,
      String(formData.get("subject") || ""),
      String(formData.get("body") || ""),
    ],
  );
  revalidatePath(`/crm/leads/${leadId}`);
  redirect(
    `/crm/leads/${leadId}?draft=${draftId}&reviewed=1${from ? `&from=${encodeURIComponent(from)}` : ""}`,
  );
}

export async function sendMailTestAction(formData: FormData) {
  const session = await requireSession();
  const draftId = String(formData.get("draft_id"));
  const leadId = String(formData.get("lead_id"));
  const draft = await sqlOne<{
    id: string;
    subject: string;
    body: string;
    lead_id: string;
    status: string;
  }>(`select * from crm_mail_drafts where id = $1 and garage_id = $2`, [
    draftId,
    session.garageId,
  ]);
  if (!draft) throw new Error("Entwurf nicht gefunden.");
  if (draft.status !== "geprueft" && draft.status !== "gesendet_test") {
    redirect(
      `/crm/leads/${leadId}?error=` +
        encodeURIComponent("Versand erst nach Freigabe möglich."),
    );
  }
  const lead = await assertLead(session.garageId, leadId);
  const garage = await getGarage(session);
  const toEmail = String(lead.email || "demo@example.ch");

  await sql(
    `insert into crm_mail_log (
      garage_id, lead_id, draft_id, direction, to_email, from_email, subject, body,
      mode, status, conversation_status, matched
    ) values ($1,$2,$3,'out',$4,$5,$6,$7,'test','preview','antwort_offen', true)`,
    [
      session.garageId,
      leadId,
      draftId,
      toEmail,
      garage.email || "info@bahnhof-garage.ch",
      draft.subject,
      draft.body,
    ],
  );
  await sql(
    `insert into crm_interactions (
      garage_id, lead_id, channel, direction, subject, body, status_snapshot
    ) values ($1,$2,'mail','out',$3,$4,'antwort_offen')`,
    [session.garageId, leadId, draft.subject, draft.body],
  );
  await sql(
    `update crm_mail_drafts set status = 'gesendet_test', sent_at = now()
     where id = $1 and garage_id = $2`,
    [draftId, session.garageId],
  );
  await sql(
    `update crm_leads
     set conversation_status = 'antwort_offen', status = 'gesendet',
         follow_up_at = current_date + 3, updated_at = now()
     where id = $1 and garage_id = $2`,
    [leadId, session.garageId],
  );
  const fromSent = safeFrom(formData.get("from"));
  revalidatePath(`/crm/leads/${leadId}`);
  redirect(
    `/crm/leads/${leadId}?sent=1${fromSent ? `&from=${encodeURIComponent(fromSent)}` : ""}`,
  );
}

export async function assignInboundMailAction(formData: FormData) {
  const session = await requireSession();
  const mailId = String(formData.get("mail_id"));
  const leadId = String(formData.get("lead_id") || "");
  const status = String(formData.get("conversation_status") || "interesse");

  const mail = await sqlOne<{ id: string }>(
    `select id from crm_mail_log where id = $1 and garage_id = $2`,
    [mailId, session.garageId],
  );
  if (!mail) throw new Error("Mail nicht gefunden.");

  if (!leadId) {
    await sql(
      `update crm_mail_log set needs_manual_review = true, matched = false
       where id = $1 and garage_id = $2`,
      [mailId, session.garageId],
    );
  } else {
    await assertLead(session.garageId, leadId);
    await sql(
      `update crm_mail_log
       set lead_id = $3, matched = true, needs_manual_review = false,
           conversation_status = $4
       where id = $1 and garage_id = $2`,
      [mailId, session.garageId, leadId, status],
    );
    const needsFollowUp =
      status === "antwort_offen" || status === "rueckfrage";
    const closes =
      status === "absage" || status === "geschlossen" || status === "zusage";
    await sql(
      `update crm_leads set
         conversation_status = $3,
         status = $3,
         follow_up_at = case when $4 then current_date + 3 else null end,
         closed_at = case when $5 then now() else closed_at end,
         updated_at = now()
       where id = $1 and garage_id = $2`,
      [leadId, session.garageId, status, needsFollowUp, closes],
    );
    const mailRow = await sqlOne<{ subject: string; body: string }>(
      `select subject, body from crm_mail_log where id = $1`,
      [mailId],
    );
    await sql(
      `insert into crm_interactions (
        garage_id, lead_id, channel, direction, subject, body, status_snapshot, mail_log_id
      ) values ($1,$2,'mail','in',$3,$4,$5,$6)`,
      [
        session.garageId,
        leadId,
        mailRow?.subject || "",
        mailRow?.body || "",
        status,
        mailId,
      ],
    );
  }
  revalidatePath("/crm");
  revalidatePath("/crm/posteingang");
  redirect("/crm/posteingang?ok=1");
}

export async function simulateReplyAction(formData: FormData) {
  const session = await requireSession();
  const leadId = String(formData.get("lead_id"));
  const status = String(formData.get("conversation_status") || "interesse");
  const body = String(
    formData.get("body") || "Danke für Ihre Nachricht – wir haben Interesse.",
  );
  const lead = await assertLead(session.garageId, leadId);
  const garage = await getGarage(session);

  const mail = await sqlOne<{ id: string }>(
    `insert into crm_mail_log (
      garage_id, lead_id, direction, to_email, from_email, subject, body,
      mode, status, conversation_status, matched, needs_manual_review
    ) values ($1,$2,'in',$3,$4,$5,$6,'test','preview',$7,true,false)
    returning id`,
    [
      session.garageId,
      leadId,
      garage.email || "info@bahnhof-garage.ch",
      lead.email || "demo@example.ch",
      `Re: Partnerschaft – ${leadDisplayName(lead as never)}`,
      body,
      status,
    ],
  );

  await sql(
    `insert into crm_interactions (
      garage_id, lead_id, channel, direction, subject, body, status_snapshot, mail_log_id
    ) values ($1,$2,'mail','in',$3,$4,$5,$6)`,
    [
      session.garageId,
      leadId,
      `Antwort (${status})`,
      body,
      status,
      mail!.id,
    ],
  );

  const closeStatuses = ["absage", "geschlossen", "zusage"];
  await sql(
    `update crm_leads set
       conversation_status = $3,
       status = $3,
       follow_up_at = null,
       closed_at = case when $3 = any($4::text[]) then now() else closed_at end,
       updated_at = now()
     where id = $1 and garage_id = $2`,
    [leadId, session.garageId, status, closeStatuses],
  );

  const fromReply = safeFrom(formData.get("from"));
  revalidatePath(`/crm/leads/${leadId}`);
  redirect(
    `/crm/leads/${leadId}?reply=1${fromReply ? `&from=${encodeURIComponent(fromReply)}` : ""}`,
  );
}

export async function convertLeadAction(formData: FormData) {
  const session = await requireSession();
  const leadId = String(formData.get("lead_id"));
  const createOffer = formData.get("create_offer") === "on";
  const lead = await assertLead(session.garageId, leadId);

  let customerId = lead.customer_id as string | null;
  if (!customerId) {
    const customer = await sqlOne<{ id: string }>(
      `insert into customers (
        garage_id, customer_type, company_name, first_name, last_name,
        email, phone, street, zip, city, industry, need_hint, source,
        converted_from_lead_id, notes
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
      returning id`,
      [
        session.garageId,
        lead.lead_type || "firma",
        lead.company_name || null,
        lead.first_name || null,
        lead.last_name || null,
        lead.email || null,
        lead.phone || null,
        lead.street || null,
        lead.zip || null,
        lead.city || null,
        lead.industry || null,
        lead.need_hint || null,
        lead.source || null,
        leadId,
        lead.notes || null,
      ],
    );
    customerId = customer!.id;
    if (lead.first_name || lead.last_name || lead.email) {
      await sql(
        `insert into customer_contacts (
          garage_id, customer_id, first_name, last_name, role_title, email, phone, is_primary
        ) values ($1,$2,$3,$4,$5,$6,$7,true)`,
        [
          session.garageId,
          customerId,
          lead.first_name || null,
          lead.last_name || null,
          lead.contact_role || null,
          lead.email || null,
          lead.phone || null,
        ],
      );
    }
  }

  await sql(
    `update crm_leads set
       customer_id = $3,
       conversation_status = 'zusage',
       status = 'zusage',
       closed_at = now(),
       updated_at = now()
     where id = $1 and garage_id = $2`,
    [leadId, session.garageId, customerId],
  );
  await sql(
    `update crm_interactions set customer_id = $3
     where lead_id = $1 and garage_id = $2`,
    [leadId, session.garageId, customerId],
  );
  await sql(
    `insert into customer_notes (garage_id, customer_id, body, created_by)
     values ($1,$2,$3,$4)`,
    [
      session.garageId,
      customerId,
      `Aus Lead übernommen (${leadDisplayName(lead as never)}). Verlauf bleibt im CRM sichtbar.`,
      session.fullName,
    ],
  );

  if (createOffer) {
    // Need a vehicle – create placeholder if none
    let vehicle = await sqlOne<{ id: string }>(
      `select id from vehicles where customer_id = $1 and garage_id = $2 limit 1`,
      [customerId, session.garageId],
    );
    if (!vehicle) {
      vehicle = await sqlOne<{ id: string }>(
        `insert into vehicles (garage_id, customer_id, plate, make, model, notes)
         values ($1,$2,$3,'Marke','Modell','Aus Akquise angelegt')
         returning id`,
        [
          session.garageId,
          customerId,
          `AKQ-${String(Date.now()).slice(-6)}`,
        ],
      );
    }
    const number = await nextDocumentNumber(session.garageId, "offer");
    const title = String(lead.need_hint || "Serviceofferte aus Akquise");
    const vat = 8.1;
    const subtotal = 280;
    const vatTotal = Math.round(subtotal * vat) / 100;
    const total = Math.round((subtotal + vatTotal) * 100) / 100;
    const offer = await sqlOne<{ id: string }>(
      `insert into offers (
        garage_id, customer_id, vehicle_id, number, status, title, valid_until,
        subtotal, vat_total, total
      ) values ($1,$2,$3,$4,'entwurf',$5,current_date+30,$6,$7,$8)
      returning id`,
      [
        session.garageId,
        customerId,
        vehicle!.id,
        number,
        title,
        subtotal,
        vatTotal,
        total,
      ],
    );
    await sql(
      `insert into offer_items (
        offer_id, garage_id, position, description, quantity, unit, unit_price, vat_rate, line_total
      ) values ($1,$2,1,$3,1,'Pauschale',$4,$5,$4)`,
      [offer!.id, session.garageId, title, subtotal, vat],
    );
    revalidatePath("/crm");
    revalidatePath("/kunden");
    redirect(`/offerten/${offer!.id}`);
  }

  revalidatePath("/crm");
  revalidatePath("/kunden");
  redirect(`/kunden/${customerId}?from_lead=1`);
}

export async function addCustomerNoteAction(formData: FormData) {
  const session = await requireSession();
  const customerId = String(formData.get("customer_id"));
  const owned = await sqlOne(
    `select id from customers where id = $1 and garage_id = $2`,
    [customerId, session.garageId],
  );
  if (!owned) throw new Error("Kunde nicht gefunden.");
  await sql(
    `insert into customer_notes (garage_id, customer_id, body, created_by)
     values ($1,$2,$3,$4)`,
    [
      session.garageId,
      customerId,
      String(formData.get("body") || ""),
      session.fullName,
    ],
  );
  revalidatePath(`/kunden/${customerId}`);
  redirect(`/kunden/${customerId}`);
}

export async function addCustomerContactAction(formData: FormData) {
  const session = await requireSession();
  const customerId = String(formData.get("customer_id"));
  const owned = await sqlOne(
    `select id from customers where id = $1 and garage_id = $2`,
    [customerId, session.garageId],
  );
  if (!owned) throw new Error("Kunde nicht gefunden.");
  await sql(
    `insert into customer_contacts (
      garage_id, customer_id, first_name, last_name, role_title, email, phone, is_primary
    ) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      session.garageId,
      customerId,
      formData.get("first_name") || null,
      formData.get("last_name") || null,
      formData.get("role_title") || null,
      formData.get("email") || null,
      formData.get("phone") || null,
      formData.get("is_primary") === "on",
    ],
  );
  revalidatePath(`/kunden/${customerId}`);
  redirect(`/kunden/${customerId}`);
}
