-- Phase 5: KI-Assistent, Umsatzvorschläge, verschlüsselte Anbieter-Keys

ALTER TABLE ai_settings ADD COLUMN IF NOT EXISTS model TEXT NOT NULL DEFAULT 'grok-2-latest';
ALTER TABLE ai_settings ADD COLUMN IF NOT EXISTS api_key_ciphertext TEXT;
ALTER TABLE ai_settings ADD COLUMN IF NOT EXISTS api_key_hint TEXT;
ALTER TABLE ai_settings ADD COLUMN IF NOT EXISTS last_test_at TIMESTAMPTZ;
ALTER TABLE ai_settings ADD COLUMN IF NOT EXISTS last_test_ok BOOLEAN;
ALTER TABLE ai_settings ADD COLUMN IF NOT EXISTS last_test_message TEXT;
ALTER TABLE ai_settings ADD COLUMN IF NOT EXISTS usage_month TEXT;
ALTER TABLE ai_settings ADD COLUMN IF NOT EXISTS usage_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ai_settings ADD COLUMN IF NOT EXISTS usage_cost_chf NUMERIC(12,4) NOT NULL DEFAULT 0;
ALTER TABLE ai_settings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- monthly_limit bereits vorhanden; Default setzen falls leer
UPDATE ai_settings
SET monthly_limit = COALESCE(monthly_limit, 50.00),
    model = COALESCE(NULLIF(model, ''), 'grok-2-latest'),
    provider = COALESCE(NULLIF(provider, ''), 'xai')
WHERE garage_id = '11111111-1111-1111-1111-111111111111';

-- Abnahme 5: KI standardmässig deaktiviert, Werkstatt bleibt nutzbar
UPDATE ai_settings
SET enabled = FALSE
WHERE garage_id = '11111111-1111-1111-1111-111111111111';

UPDATE garages
SET modules_ai = TRUE
WHERE id = '11111111-1111-1111-1111-111111111111';

CREATE TABLE IF NOT EXISTS ai_usage_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  model TEXT,
  action TEXT NOT NULL,
  tokens_in INTEGER,
  tokens_out INTEGER,
  cost_chf NUMERIC(12,4) NOT NULL DEFAULT 0,
  ok BOOLEAN NOT NULL DEFAULT TRUE,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_garage_time
  ON ai_usage_log(garage_id, created_at DESC);

-- Assistent-Entwürfe (Texte, Umbuchungen, Offerten, Rechnungsentwürfe) – Freigabe nötig
CREATE TABLE IF NOT EXISTS assistant_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  draft_type TEXT NOT NULL,
  -- sms_text | mail_text | reschedule | offer | invoice
  title TEXT NOT NULL,
  summary TEXT,
  payload_json TEXT NOT NULL DEFAULT '{}',
  rationale TEXT,
  status TEXT NOT NULL DEFAULT 'vorgeschlagen',
  -- vorgeschlagen | freigegeben | abgelehnt | angewendet
  created_by TEXT,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  related_offer_id UUID,
  related_work_order_id UUID,
  related_customer_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_assistant_drafts_garage
  ON assistant_drafts(garage_id, status, created_at DESC);

-- Externe Umsatzquellen (Ofri/Renovero etc.) – manueller Link oder freigegebene Schnittstelle
CREATE TABLE IF NOT EXISTS revenue_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  source_type TEXT NOT NULL DEFAULT 'manual_link',
  -- manual_link | interface
  url TEXT,
  region TEXT,
  typical_revenue NUMERIC(12,2),
  distance_km NUMERIC(8,1),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  UNIQUE (garage_id, code)
);

INSERT INTO revenue_sources (id, garage_id, code, name, source_type, url, region, typical_revenue, distance_km, notes)
VALUES
  (
    'f5f5f5f5-f5f5-f5f5-f5f5-f5f5f5f5f501',
    '11111111-1111-1111-1111-111111111111',
    'ofri',
    'Ofri – regionale Aufträge',
    'manual_link',
    'https://www.ofri.ch/',
    'Aargau / Baden-Brugg',
    450.00,
    8.0,
    'Manueller Link – keine Live-Schnittstelle'
  ),
  (
    'f5f5f5f5-f5f5-f5f5-f5f5-f5f5f5f5f502',
    '11111111-1111-1111-1111-111111111111',
    'renovero',
    'Renovero – regionale Aufträge',
    'manual_link',
    'https://www.renovero.ch/',
    'Region Mellingen',
    380.00,
    5.0,
    'Manueller Link – Freigabe für Schnittstelle offen'
  )
ON CONFLICT (garage_id, code) DO UPDATE SET
  name = EXCLUDED.name,
  url = EXCLUDED.url,
  typical_revenue = EXCLUDED.typical_revenue,
  distance_km = EXCLUDED.distance_km,
  notes = EXCLUDED.notes,
  active = TRUE;

-- Firmenkunden-Hinweis für Reinigungs-Vorschläge (Demo)
UPDATE customers
SET need_hint = COALESCE(need_hint, 'Innenreinigung Flotte periodisch')
WHERE id = 'cccccccc-cccc-cccc-cccc-ccccccccccc3'
  AND garage_id = '11111111-1111-1111-1111-111111111111';

-- Demo-Entwurf zur Freigabe (SMS-Text, vorbereitet ohne Live-KI)
INSERT INTO assistant_drafts (
  id, garage_id, draft_type, title, summary, payload_json, rationale, status, created_by,
  related_work_order_id, related_customer_id
) VALUES (
  'a5a5a5a5-a5a5-a5a5-a5a5-a5a5a5a5a501',
  '11111111-1111-1111-1111-111111111111',
  'sms_text',
  'Abhol-SMS Entwurf WA-0017',
  'Vorbereiteter SMS-Text für Radwechsel Sommer (Testmodus).',
  '{"to_phone":"+41 56 987 65 43","body":"Guten Tag Mellingen Logistik AG, Ihr Fahrzeug AG 998877 ist abholbereit. Bahnhof Garage Mellingen."}',
  'Auftrag abholbereit; Text aus Vorlage generiert (deterministisch, KI nicht verbunden).',
  'vorgeschlagen',
  'Assistent',
  'ffffffff-ffff-ffff-ffff-fffffffffff3',
  'cccccccc-cccc-cccc-cccc-ccccccccccc3'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO assistant_drafts (
  id, garage_id, draft_type, title, summary, payload_json, rationale, status, created_by,
  related_offer_id, related_customer_id
) VALUES (
  'a5a5a5a5-a5a5-a5a5-a5a5-a5a5a5a5a502',
  '11111111-1111-1111-1111-111111111111',
  'offer',
  'Erinnerung Offerte OF-0041',
  'Kurzer Nachfassttext für offene Offerte Bremsbeläge.',
  '{"offer_number":"OF-0041","subject":"Ihre Offerte OF-0041","body":"Guten Tag, wir möchten kurz nachfragen, ob die Offerte OF-0041 (Bremsbeläge vorne) noch aktuell ist. Gerne reservieren wir einen Termin."}',
  'Offerte noch offen; Nachfassen erhöht Abschlusswahrscheinlichkeit bei freier Kapazität.',
  'vorgeschlagen',
  'Assistent',
  'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee2',
  'cccccccc-cccc-cccc-cccc-ccccccccccc2'
) ON CONFLICT (id) DO NOTHING;
