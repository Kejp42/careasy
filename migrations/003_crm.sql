-- Phase 2: CRM / Akquise

ALTER TABLE customers ADD COLUMN IF NOT EXISTS industry TEXT;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS need_hint TEXT;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS source TEXT;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS converted_from_lead_id UUID;

ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS industry TEXT;
ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS need_hint TEXT;
ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'mittel';
ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS street TEXT;
ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS zip TEXT;
ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT 'CH';
ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS contact_role TEXT;
ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS import_batch_id UUID;
ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES customers(id);
ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS conversation_status TEXT NOT NULL DEFAULT 'neu';
ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;
ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Statuswerte conversation_status:
-- neu | entwurf | gesendet | antwort_offen | rueckfrage | interesse | absage | zusage | geschlossen

CREATE TABLE IF NOT EXISTS customer_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  first_name TEXT,
  last_name TEXT,
  role_title TEXT,
  email TEXT,
  phone TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_customer_contacts_customer ON customer_contacts(customer_id);

CREATE TABLE IF NOT EXISTS crm_import_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  source_default TEXT,
  priority_default TEXT NOT NULL DEFAULT 'mittel',
  row_count INTEGER NOT NULL DEFAULT 0,
  imported_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crm_mail_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES crm_leads(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  industry TEXT,
  need_hint TEXT,
  status TEXT NOT NULL DEFAULT 'entwurf', -- entwurf | geprueft | gesendet_test
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crm_mail_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  lead_id UUID REFERENCES crm_leads(id) ON DELETE SET NULL,
  draft_id UUID REFERENCES crm_mail_drafts(id) ON DELETE SET NULL,
  direction TEXT NOT NULL DEFAULT 'out', -- out | in
  to_email TEXT NOT NULL,
  from_email TEXT,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'test',
  status TEXT NOT NULL DEFAULT 'preview',
  conversation_status TEXT,
  matched BOOLEAN NOT NULL DEFAULT TRUE,
  needs_manual_review BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customer_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE crm_interactions ADD COLUMN IF NOT EXISTS mail_log_id UUID REFERENCES crm_mail_log(id);
ALTER TABLE crm_interactions ADD COLUMN IF NOT EXISTS status_snapshot TEXT;

UPDATE garages SET modules_crm = TRUE WHERE id = '11111111-1111-1111-1111-111111111111';
