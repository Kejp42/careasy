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

-- Demo-Leads / Historie
INSERT INTO crm_leads (
  id, garage_id, lead_type, company_name, first_name, last_name, email, phone,
  source, status, conversation_status, industry, need_hint, priority, city, follow_up_at, notes
) VALUES
  (
    'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c101',
    '11111111-1111-1111-1111-111111111111',
    'firma', 'Aargau Bau AG', 'Tom', 'Hug', 'tom.hug@aargau-bau.example.ch', '+41 56 400 10 10',
    'Excel-Import Demo', 'neu', 'neu', 'Bau', 'Flottenservice', 'hoch', 'Baden', NULL, 'Interessent Flotte'
  ),
  (
    'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c102',
    '11111111-1111-1111-1111-111111111111',
    'firma', 'Seetal Gastro GmbH', 'Lia', 'Roth', 'lia.roth@seetal-gastro.example.ch', '+41 56 400 20 20',
    'Messe Demo', 'gesendet', 'antwort_offen', 'Gastro', 'Service + Radwechsel', 'mittel', 'Lenzburg',
    CURRENT_DATE - 1, 'Wiedervorlage fällig'
  ),
  (
    'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c103',
    '11111111-1111-1111-1111-111111111111',
    'privat', NULL, 'Jonas', 'Widmer', 'jonas.widmer@example.ch', '+41 79 555 66 77',
    'Empfehlung', 'interesse', 'interesse', NULL, 'Service Golf', 'niedrig', 'Mellingen', NULL, 'Privatlead'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO crm_mail_drafts (
  id, garage_id, lead_id, subject, body, industry, need_hint, status, reviewed_by, reviewed_at
) VALUES (
  'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d101',
  '11111111-1111-1111-1111-111111111111',
  'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c102',
  'Werkstattpartner für Seetal Gastro GmbH',
  'Guten Tag Frau Roth

Gerne stellen wir Ihnen die Bahnhof Garage Mellingen als Partner für Service und Radwechsel Ihrer Fahrzeuge vor.

Freundliche Grüsse
Bahnhof Garage Mellingen GmbH',
  'Gastro',
  'Service + Radwechsel',
  'gesendet_test',
  'Demo Werkstattleitung',
  now() - interval '3 days'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO crm_mail_log (
  id, garage_id, lead_id, draft_id, direction, to_email, from_email, subject, body, mode, status, conversation_status, matched
) VALUES (
  'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a101',
  '11111111-1111-1111-1111-111111111111',
  'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c102',
  'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d101',
  'out',
  'lia.roth@seetal-gastro.example.ch',
  'info@bahnhof-garage.ch',
  'Werkstattpartner für Seetal Gastro GmbH',
  'Guten Tag Frau Roth – Testversand (kein Live-Versand).',
  'test',
  'preview',
  'antwort_offen',
  TRUE
) ON CONFLICT (id) DO NOTHING;

INSERT INTO crm_interactions (
  id, garage_id, lead_id, channel, direction, subject, body, status_snapshot
) VALUES (
  'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b101',
  '11111111-1111-1111-1111-111111111111',
  'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c102',
  'mail',
  'out',
  'Werkstattpartner für Seetal Gastro GmbH',
  'Testversand protokolliert',
  'antwort_offen'
) ON CONFLICT (id) DO NOTHING;

-- Unklare Zuordnung (manuell prüfbar)
INSERT INTO crm_mail_log (
  id, garage_id, lead_id, direction, to_email, from_email, subject, body, mode, status, matched, needs_manual_review
) VALUES (
  'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a102',
  '11111111-1111-1111-1111-111111111111',
  NULL,
  'in',
  'info@bahnhof-garage.ch',
  'unbekannt@example.ch',
  'Anfrage Werkstatt',
  'Können Sie uns ein Angebot machen?',
  'test',
  'preview',
  FALSE,
  TRUE
) ON CONFLICT (id) DO NOTHING;

INSERT INTO customer_contacts (
  id, garage_id, customer_id, first_name, last_name, role_title, email, phone, is_primary
) VALUES (
  'cc0cc0cc-cc0c-cc0c-cc0c-cc0cc0cc0c01',
  '11111111-1111-1111-1111-111111111111',
  'cccccccc-cccc-cccc-cccc-ccccccccccc3',
  'Eva',
  'Steiner',
  'Flottenleitung',
  'flotte@mellingen-logistik.ch',
  '+41 56 987 65 43',
  TRUE
) ON CONFLICT (id) DO NOTHING;

INSERT INTO customer_notes (
  id, garage_id, customer_id, body, created_by
) VALUES (
  'e0e0e0e0-e0e0-e0e0-e0e0-e0e0e0e0e001',
  '11111111-1111-1111-1111-111111111111',
  'cccccccc-cccc-cccc-cccc-ccccccccccc3',
  'Stammkunde Flotte – bevorzugt Termine am Morgen.',
  'Demo Werkstattleitung'
) ON CONFLICT (id) DO NOTHING;
