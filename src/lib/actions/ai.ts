"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAiStatus, testAiConnection, AI_PROVIDERS } from "../ai";
import {
  answerAssistantQuestion,
  prepareDeterministicDrafts,
} from "../assistant";
import { requireSession } from "../auth";
import { encryptSecret, secretHint } from "../crypto";
import { sql, sqlOne } from "../db";

export async function saveAiSettingsAction(formData: FormData) {
  const session = await requireSession();
  const enabled = String(formData.get("enabled") || "") === "1";
  const provider = String(formData.get("provider") || "xai");
  const model = String(formData.get("model") || "grok-2-latest");
  const monthlyLimit = formData.get("monthly_limit")
    ? Number(formData.get("monthly_limit"))
    : null;
  const apiKeyRaw = String(formData.get("api_key") || "").trim();
  const clearKey = String(formData.get("clear_key") || "") === "1";

  const allowed = AI_PROVIDERS.some((p) => p.id === provider);
  if (!allowed) throw new Error("Unbekannter Anbieter.");

  let ciphertext: string | null | undefined;
  let hint: string | null | undefined;
  if (clearKey) {
    ciphertext = null;
    hint = null;
  } else if (apiKeyRaw) {
    ciphertext = encryptSecret(apiKeyRaw);
    hint = secretHint(apiKeyRaw);
  }

  if (ciphertext !== undefined) {
    await sql(
      `update ai_settings set
         enabled = $2,
         provider = $3,
         model = $4,
         monthly_limit = $5,
         api_key_ciphertext = $6,
         api_key_hint = $7,
         updated_at = now()
       where garage_id = $1`,
      [
        session.garageId,
        enabled,
        provider,
        model,
        monthlyLimit,
        ciphertext,
        hint,
      ],
    );
  } else {
    await sql(
      `update ai_settings set
         enabled = $2,
         provider = $3,
         model = $4,
         monthly_limit = $5,
         updated_at = now()
       where garage_id = $1`,
      [session.garageId, enabled, provider, model, monthlyLimit],
    );
  }

  revalidatePath("/einstellungen");
  revalidatePath("/assistent");
  redirect("/einstellungen?ai=saved");
}

export async function testAiConnectionAction() {
  const session = await requireSession();
  await testAiConnection(session.garageId);
  revalidatePath("/einstellungen");
  redirect("/einstellungen?ai=tested");
}

export async function askAssistantAction(formData: FormData) {
  const session = await requireSession();
  const question = String(formData.get("question") || "").trim();
  if (!question) throw new Error("Frage eingeben.");
  // Persist last Q in query for SSR display
  const encoded = encodeURIComponent(question);
  revalidatePath("/assistent");
  redirect(`/assistent?q=${encoded}`);
}

export async function refreshAssistantDraftsAction() {
  const session = await requireSession();
  await prepareDeterministicDrafts(session.garageId, session.fullName);
  revalidatePath("/assistent");
  redirect("/assistent?drafts=1");
}

export async function reviewAssistantDraftAction(formData: FormData) {
  const session = await requireSession();
  const id = String(formData.get("draft_id"));
  const decision = String(formData.get("decision")); // freigeben | ablehnen | anwenden
  const draft = await sqlOne<{
    id: string;
    draft_type: string;
    status: string;
    payload_json: string;
    related_work_order_id: string | null;
  }>(`select * from assistant_drafts where id = $1 and garage_id = $2`, [
    id,
    session.garageId,
  ]);
  if (!draft) throw new Error("Entwurf nicht gefunden.");

  if (decision === "ablehnen") {
    await sql(
      `update assistant_drafts set status = 'abgelehnt', reviewed_by = $3, reviewed_at = now()
       where id = $1 and garage_id = $2`,
      [id, session.garageId, session.fullName],
    );
    revalidatePath("/assistent");
    redirect("/assistent");
  }

  if (decision === "freigeben") {
    await sql(
      `update assistant_drafts set status = 'freigegeben', reviewed_by = $3, reviewed_at = now()
       where id = $1 and garage_id = $2`,
      [id, session.garageId, session.fullName],
    );
    revalidatePath("/assistent");
    redirect("/assistent?ok=freigegeben");
  }

  if (decision === "anwenden") {
    if (draft.status === "vorgeschlagen") {
      await sql(
        `update assistant_drafts set status = 'freigegeben', reviewed_by = $3, reviewed_at = now()
         where id = $1 and garage_id = $2`,
        [id, session.garageId, session.fullName],
      );
    }
    await sql(
      `update assistant_drafts set status = 'angewendet', reviewed_by = $3, reviewed_at = now()
       where id = $1 and garage_id = $2`,
      [id, session.garageId, session.fullName],
    );
    revalidatePath("/assistent");
    // Rechnungsentwurf: Mitarbeitende finalisieren am Auftrag (kein Auto-Live)
    if (draft.draft_type === "invoice" && draft.related_work_order_id) {
      redirect(
        `/auftraege/${draft.related_work_order_id}?assistant=invoice`,
      );
    }
    if (draft.draft_type === "sms_text") {
      redirect("/assistent?ok=sms_freigegeben");
    }
    redirect("/assistent?ok=angewendet");
  }

  revalidatePath("/assistent");
  redirect("/assistent");
}

export async function getAssistantPageData(question?: string) {
  const session = await requireSession();
  const ai = await getAiStatus(session.garageId);
  const answer = question
    ? await answerAssistantQuestion(session.garageId, question)
    : null;
  return { session, ai, answer };
}
