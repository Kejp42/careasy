-- LOCAL/DEV ONLY – demo rows for 006_assistant.sql
-- Applied only with local PGlite after seeds/002_demo.sql.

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
