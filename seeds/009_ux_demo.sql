-- LOCAL/DEV ONLY – UX-Abnahme: Distanz + Gartenbaubetrieb ≤ 5 km
-- Applied only with local PGlite after prior seeds.

UPDATE crm_leads SET distance_km = 8.5, zip = '5400'
WHERE id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c101';

UPDATE crm_leads SET distance_km = 11.0, zip = '5600'
WHERE id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c102';

UPDATE crm_leads SET distance_km = 0.5, zip = '5507'
WHERE id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c103';

INSERT INTO crm_leads (
  id, garage_id, lead_type, company_name, first_name, last_name, email, phone,
  source, status, conversation_status, industry, need_hint, priority,
  street, zip, city, distance_km, follow_up_at, notes
) VALUES (
  'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c104',
  '11111111-1111-1111-1111-111111111111',
  'firma',
  'Seetal Gartenbau GmbH',
  'Marco',
  'Keller',
  'marco.keller@seetal-gartenbau.example.ch',
  '+41 56 450 30 30',
  'Excel-Import Demo',
  'neu',
  'neu',
  'Gartenbau',
  'Flottenservice + Radwechsel',
  'hoch',
  'Dorfstrasse 12',
  '5507',
  'Mellingen',
  3.2,
  NULL,
  'Gartenbaubetrieb in der Nähe – Abnahme-Aufgabe ≤ 5 km'
)
ON CONFLICT (id) DO UPDATE SET
  industry = EXCLUDED.industry,
  city = EXCLUDED.city,
  zip = EXCLUDED.zip,
  distance_km = EXCLUDED.distance_km,
  conversation_status = EXCLUDED.conversation_status,
  need_hint = EXCLUDED.need_hint,
  notes = EXCLUDED.notes;

-- Verkaufsofferten-Zähler hinter Demo-VO-0001 halten
UPDATE garages
SET next_sales_offer_number = greatest(
  next_sales_offer_number,
  coalesce((
    select max(nullif(regexp_replace(number, '\D', '', 'g'), '')::int)
    from sales_offers
    where garage_id = '11111111-1111-1111-1111-111111111111'
  ), 0) + 1
)
WHERE id = '11111111-1111-1111-1111-111111111111';
