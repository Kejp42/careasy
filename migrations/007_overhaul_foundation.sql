-- Überarbeitung: zentrale Einstellungen, Bank, Katalog, Audit, QR-Anmeldung, Ausweis, Ankauf, Unfall

-- ——— Garage Profil erweitern ———
ALTER TABLE garages ADD COLUMN IF NOT EXISTS website TEXT;
ALTER TABLE garages ADD COLUMN IF NOT EXISTS logo_url TEXT;
ALTER TABLE garages ADD COLUMN IF NOT EXISTS opening_hours TEXT;
ALTER TABLE garages ADD COLUMN IF NOT EXISTS short_intro TEXT;
ALTER TABLE garages ADD COLUMN IF NOT EXISTS services_text TEXT;
ALTER TABLE garages ADD COLUMN IF NOT EXISTS signature_mail TEXT;
ALTER TABLE garages ADD COLUMN IF NOT EXISTS signature_sms TEXT;
ALTER TABLE garages ADD COLUMN IF NOT EXISTS payment_terms_days INTEGER NOT NULL DEFAULT 30;
ALTER TABLE garages ADD COLUMN IF NOT EXISTS qr_reference_type TEXT NOT NULL DEFAULT 'qrr';
-- qrr | non
ALTER TABLE garages ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE garages SET
  website = COALESCE(website, 'https://www.bahnhof-garage.ch'),
  opening_hours = COALESCE(opening_hours, 'Mo–Fr 07:30–12:00 / 13:00–17:00'),
  short_intro = COALESCE(short_intro, 'Ihre Garage in Mellingen für Service, Reifen und Fahrzeughandel.'),
  services_text = COALESCE(services_text, 'Service, Diagnose, Radwechsel, Reifenmontage, Reifenhotel, Innenreinigung, Ankauf/Verkauf'),
  signature_mail = COALESCE(signature_mail, E'Freundliche Grüsse\nBahnhof Garage Mellingen GmbH\nBahnhofstrasse 12, 5507 Mellingen\nTel. +41 56 123 45 67'),
  signature_sms = COALESCE(signature_sms, 'Bahnhof Garage Mellingen'),
  logo_url = COALESCE(logo_url, '/demo/garage-logo.svg')
WHERE id = '11111111-1111-1111-1111-111111111111';

-- ——— Bankverbindungen ———
CREATE TABLE IF NOT EXISTS bank_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  bank_name TEXT,
  iban TEXT NOT NULL,
  qr_iban TEXT,
  reference_type TEXT NOT NULL DEFAULT 'qrr',
  payment_terms_days INTEGER NOT NULL DEFAULT 30,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  approved BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bank_accounts_garage ON bank_accounts(garage_id);

INSERT INTO bank_accounts (
  id, garage_id, label, bank_name, iban, qr_iban, reference_type, payment_terms_days, is_default, approved
) VALUES (
  'b0b0b0b0-b0b0-b0b0-b0b0-b0b0b0b0b001',
  '11111111-1111-1111-1111-111111111111',
  'Hauptkonto PostFinance',
  'PostFinance AG',
  'CH4431999123000889012',
  'CH4431999123000889012',
  'qrr', 30, TRUE, TRUE
) ON CONFLICT (id) DO NOTHING;

INSERT INTO bank_accounts (
  id, garage_id, label, bank_name, iban, qr_iban, reference_type, payment_terms_days, is_default, approved
) VALUES (
  'b0b0b0b0-b0b0-b0b0-b0b0-b0b0b0b0b002',
  '11111111-1111-1111-1111-111111111111',
  'Reservekonto (freigegeben)',
  'UBS Switzerland AG',
  'CH9300762011623852957',
  'CH9300762011623852957',
  'qrr', 30, FALSE, TRUE
) ON CONFLICT (id) DO NOTHING;

-- Snapshot-Felder auf Rechnungen (ausgestellte behalten Original)
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS bank_account_id UUID REFERENCES bank_accounts(id);
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS snapshot_iban TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS snapshot_qr_iban TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS snapshot_bank_name TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS snapshot_garage_name TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS snapshot_garage_address TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS snapshot_mwst TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS snapshot_json TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS issued_config_frozen BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE offers ADD COLUMN IF NOT EXISTS snapshot_json TEXT;
ALTER TABLE offers ADD COLUMN IF NOT EXISTS issued_config_frozen BOOLEAN NOT NULL DEFAULT FALSE;

-- ——— Audit-Log ———
CREATE TABLE IF NOT EXISTS audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  actor_user_id UUID,
  actor_name TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  before_json TEXT,
  after_json TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_garage_time ON audit_log(garage_id, created_at DESC);

-- ——— Mitarbeitende: Verknüpfung User, erweiterte Felder ———
ALTER TABLE employees ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS work_days TEXT NOT NULL DEFAULT '1,2,3,4,5';
ALTER TABLE employees ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE resources ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE resources ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- ——— Nummernkreise zentral ———
CREATE TABLE IF NOT EXISTS number_series (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  label TEXT NOT NULL,
  prefix TEXT NOT NULL,
  next_number INTEGER NOT NULL DEFAULT 1,
  pad INTEGER NOT NULL DEFAULT 4,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (garage_id, code)
);

INSERT INTO number_series (id, garage_id, code, label, prefix, next_number, pad)
VALUES
  ('70707070-7070-7070-7070-000000000005', '11111111-1111-1111-1111-111111111111', 'offer', 'Offerten', 'OF', 43, 4),
  ('70707070-7070-7070-7070-000000000006', '11111111-1111-1111-1111-111111111111', 'invoice', 'Rechnungen', 'RE', 1006, 4),
  ('70707070-7070-7070-7070-000000000007', '11111111-1111-1111-1111-111111111111', 'work_order', 'Werkstattaufträge', 'WA', 21, 4),
  ('70707070-7070-7070-7070-000000000008', '11111111-1111-1111-1111-111111111111', 'sales_offer', 'Verkaufsofferten', 'VO', 2, 4)
ON CONFLICT (garage_id, code) DO NOTHING;

-- ——— Leistungskatalog (erweitert price_templates) ———
ALTER TABLE price_templates ADD COLUMN IF NOT EXISTS unit TEXT NOT NULL DEFAULT 'Pauschale';
ALTER TABLE price_templates ADD COLUMN IF NOT EXISTS vat_rate NUMERIC(5,2);
ALTER TABLE price_templates ADD COLUMN IF NOT EXISTS cost_estimate NUMERIC(12,2);

-- ——— Message templates (Mail/SMS erweiterbar) ———
CREATE TABLE IF NOT EXISTS message_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'sms',
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  subject TEXT,
  body TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (garage_id, channel, code)
);

INSERT INTO message_templates (id, garage_id, channel, code, name, subject, body)
SELECT
  '70707070-7070-7070-7070-000000000001',
  garage_id, 'sms', code, name, NULL, body
FROM sms_templates
WHERE garage_id = '11111111-1111-1111-1111-111111111111'
ON CONFLICT (garage_id, channel, code) DO NOTHING;

INSERT INTO message_templates (id, garage_id, channel, code, name, subject, body)
VALUES
  (
    '70707070-7070-7070-7070-000000000002',
    '11111111-1111-1111-1111-111111111111',
    'mail', 'termin_bestaetigung', 'Terminbestätigung',
    'Terminbestätigung Bahnhof Garage Mellingen',
    E'Guten Tag {{kunde}},\n\nwir bestätigen Ihren Termin am {{termin}} für {{fahrzeug}}.\n\n{{signatur}}'
  ),
  (
    '70707070-7070-7070-7070-000000000003',
    '11111111-1111-1111-1111-111111111111',
    'mail', 'offerte_nachfassen', 'Offerte nachfassen',
    'Ihre Offerte {{nummer}}',
    E'Guten Tag {{kunde}},\n\nkurz die Frage, ob die Offerte {{nummer}} noch aktuell ist. Gerne reservieren wir einen Termin.\n\n{{signatur}}'
  ),
  (
    '70707070-7070-7070-7070-000000000004',
    '11111111-1111-1111-1111-111111111111',
    'sms', 'termin_erinnerung', 'Terminerinnerung',
    NULL,
    'Erinnerung: Termin morgen {{termin}} für {{fahrzeug}}. Bahnhof Garage Mellingen'
  )
ON CONFLICT (garage_id, channel, code) DO NOTHING;

-- ——— QR-Kundenanmeldung ———
CREATE TABLE IF NOT EXISTS checkin_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'reception',
  -- reception | appointment
  appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  token_id UUID REFERENCES checkin_tokens(id) ON DELETE SET NULL,
  first_name TEXT,
  last_name TEXT,
  phone TEXT,
  email TEXT,
  plate TEXT,
  visit_reason TEXT,
  status TEXT NOT NULL DEFAULT 'neu',
  -- neu | zugeordnet | abgewiesen
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  duplicate_of_customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  duplicate_note TEXT,
  assigned_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_checkins_garage_status ON checkins(garage_id, status, created_at DESC);

INSERT INTO checkin_tokens (id, garage_id, token, kind, active)
VALUES (
  'c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c001',
  '11111111-1111-1111-1111-111111111111',
  'empfang-mellingen',
  'reception',
  TRUE
) ON CONFLICT (token) DO NOTHING;

-- ——— Fahrzeugausweis / Fotos ———
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS stammnummer TEXT;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS first_registration DATE;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS holder_name TEXT;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS billing_customer_id UUID REFERENCES customers(id);
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS title_photo_url TEXT;

CREATE TABLE IF NOT EXISTS vehicle_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE CASCADE,
  inventory_vehicle_id UUID REFERENCES inventory_vehicles(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'foto',
  -- foto | schaden | ausweis
  url TEXT NOT NULL,
  title TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_title BOOLEAN NOT NULL DEFAULT FALSE,
  keep_registration_image BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS registration_scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  inventory_vehicle_id UUID REFERENCES inventory_vehicles(id) ON DELETE SET NULL,
  image_url TEXT,
  raw_fields_json TEXT,
  confirmed_json TEXT,
  uncertain_fields TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'entwurf',
  -- entwurf | bestaetigt | verworfen
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ——— Ankaufskalkulation ———
CREATE TABLE IF NOT EXISTS purchase_candidates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  seller_name TEXT,
  seller_phone TEXT,
  seller_email TEXT,
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  year INTEGER,
  first_registration DATE,
  mileage_km INTEGER,
  plate TEXT,
  vin TEXT,
  asking_price NUMERIC(12,2),
  damage_notes TEXT,
  transport_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  parts_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  labor_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  external_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  prep_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  other_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  reserve NUMERIC(12,2) NOT NULL DEFAULT 0,
  target_margin NUMERIC(12,2) NOT NULL DEFAULT 0,
  expected_sale_low NUMERIC(12,2),
  expected_sale_mid NUMERIC(12,2),
  expected_sale_high NUMERIC(12,2),
  max_buy_conservative NUMERIC(12,2),
  max_buy_mid NUMERIC(12,2),
  max_buy_optimistic NUMERIC(12,2),
  decision TEXT NOT NULL DEFAULT 'offen',
  -- offen | pruefen | nachverhandeln | kaufen | ablehnen
  decision_note TEXT,
  inventory_vehicle_id UUID REFERENCES inventory_vehicles(id),
  status TEXT NOT NULL DEFAULT 'aktiv',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS purchase_comparables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  purchase_candidate_id UUID NOT NULL REFERENCES purchase_candidates(id) ON DELETE CASCADE,
  source_url TEXT,
  source_date DATE,
  price NUMERIC(12,2),
  make TEXT,
  model TEXT,
  year INTEGER,
  mileage_km INTEGER,
  equipment_note TEXT,
  damage_note TEXT,
  accident_known BOOLEAN,
  is_listing BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ——— Unfallakte ———
CREATE TABLE IF NOT EXISTS accident_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  inventory_vehicle_id UUID REFERENCES inventory_vehicles(id) ON DELETE SET NULL,
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  purchase_candidate_id UUID REFERENCES purchase_candidates(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  event_date DATE,
  source TEXT,
  status TEXT NOT NULL DEFAULT 'offen',
  open_questions TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS accident_parts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  accident_case_id UUID NOT NULL REFERENCES accident_cases(id) ON DELETE CASCADE,
  part_name TEXT NOT NULL,
  position_note TEXT,
  condition_note TEXT,
  open_question TEXT
);

CREATE TABLE IF NOT EXISTS accident_works (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  accident_case_id UUID NOT NULL REFERENCES accident_cases(id) ON DELETE CASCADE,
  work_order_id UUID REFERENCES work_orders(id) ON DELETE SET NULL,
  work_date DATE,
  description TEXT NOT NULL,
  parts_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  material_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  labor_hours NUMERIC(8,2) NOT NULL DEFAULT 0,
  labor_rate NUMERIC(12,2) NOT NULL DEFAULT 0,
  external_invoice NUMERIC(12,2) NOT NULL DEFAULT 0,
  estimated BOOLEAN NOT NULL DEFAULT TRUE,
  photo_before TEXT,
  photo_after TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sales_dossiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  inventory_vehicle_id UUID NOT NULL REFERENCES inventory_vehicles(id) ON DELETE CASCADE,
  accident_case_id UUID REFERENCES accident_cases(id) ON DELETE SET NULL,
  public_summary TEXT,
  internal_notes TEXT,
  approved_version TEXT,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ——— SMS-Automatisierung Modus ———
ALTER TABLE sms_templates ADD COLUMN IF NOT EXISTS send_mode TEXT NOT NULL DEFAULT 'freigabe';
-- aus | freigabe | automatisch

-- Termine: Erinnerung nach Umbuchung
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS rescheduled_from TIMESTAMPTZ;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS needs_reminder BOOLEAN NOT NULL DEFAULT FALSE;

-- Demo: eine offene Anmeldung mit Dubletten-Hinweis
INSERT INTO checkins (
  id, garage_id, token_id, first_name, last_name, phone, email, plate, visit_reason, status,
  duplicate_of_customer_id, duplicate_note
) VALUES (
  'd0d0d0d0-d0d0-d0d0-d0d0-d0d0d0d0d001',
  '11111111-1111-1111-1111-111111111111',
  'c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c001',
  'Anna', 'Fischer', '+41 79 111 22 33', 'anna.neu@example.ch', 'AG 123456', 'Service',
  'neu',
  'cccccccc-cccc-cccc-cccc-ccccccccccc1',
  'Gleiche Telefonnummer, andere E-Mail – manuelle Zuordnung nötig'
) ON CONFLICT (id) DO NOTHING;
