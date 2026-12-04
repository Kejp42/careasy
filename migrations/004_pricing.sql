-- Phase 3: Offertenvorlagen, Vergleichsfälle, Preisvorschlag

ALTER TABLE price_templates ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE price_templates ADD COLUMN IF NOT EXISTS typical_labor_min INTEGER;
ALTER TABLE price_templates ADD COLUMN IF NOT EXISTS typical_parts_cost NUMERIC(12,2);
ALTER TABLE price_templates ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 100;
ALTER TABLE price_templates ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE price_comparables ADD COLUMN IF NOT EXISTS make TEXT;
ALTER TABLE price_comparables ADD COLUMN IF NOT EXISTS model TEXT;
ALTER TABLE price_comparables ADD COLUMN IF NOT EXISTS year INTEGER;
ALTER TABLE price_comparables ADD COLUMN IF NOT EXISTS scope_note TEXT;
ALTER TABLE price_comparables ADD COLUMN IF NOT EXISTS labor_minutes INTEGER;
ALTER TABLE price_comparables ADD COLUMN IF NOT EXISTS labor_cost NUMERIC(12,2);
ALTER TABLE price_comparables ADD COLUMN IF NOT EXISTS parts_cost NUMERIC(12,2);
ALTER TABLE price_comparables ADD COLUMN IF NOT EXISTS purchase_cost NUMERIC(12,2);
ALTER TABLE price_comparables ADD COLUMN IF NOT EXISTS vehicle_class TEXT;

ALTER TABLE offers ADD COLUMN IF NOT EXISTS template_code TEXT;
ALTER TABLE offers ADD COLUMN IF NOT EXISTS service_label TEXT;
ALTER TABLE offers ADD COLUMN IF NOT EXISTS vehicle_features TEXT;
ALTER TABLE offers ADD COLUMN IF NOT EXISTS labor_minutes INTEGER;
ALTER TABLE offers ADD COLUMN IF NOT EXISTS parts_cost NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE offers ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE offers ADD COLUMN IF NOT EXISTS net_price NUMERIC(12,2);
ALTER TABLE offers ADD COLUMN IF NOT EXISTS offer_date DATE NOT NULL DEFAULT CURRENT_DATE;
ALTER TABLE offers ADD COLUMN IF NOT EXISTS billed_amount NUMERIC(12,2);
ALTER TABLE offers ADD COLUMN IF NOT EXISTS suggested_min NUMERIC(12,2);
ALTER TABLE offers ADD COLUMN IF NOT EXISTS suggested_max NUMERIC(12,2);
ALTER TABLE offers ADD COLUMN IF NOT EXISTS suggestion_mode TEXT; -- comparable | guideline | manual
ALTER TABLE offers ADD COLUMN IF NOT EXISTS suggestion_rationale TEXT;
ALTER TABLE offers ADD COLUMN IF NOT EXISTS final_price_set_by TEXT;
ALTER TABLE offers ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ;

-- Zusatzarbeiten-Freigabe separat vom Werkstattstatus
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS extra_work_status TEXT NOT NULL DEFAULT 'keine';
-- keine | beantragt | freigegeben | abgelehnt
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS extra_work_note TEXT;
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS extra_work_amount NUMERIC(12,2);

-- Vorlagen (Radwechsel ≠ Reifenmontage klar getrennt)
INSERT INTO price_templates (id, garage_id, code, name, description, guideline_price, typical_labor_min, typical_parts_cost, sort_order, notes)
VALUES
  ('f0f0f0f0-f0f0-f0f0-f0f0-f0f0f0f0f001', '11111111-1111-1111-1111-111111111111', 'service', 'Service',
   'Inspektion/Service inkl. Öl und Filter je nach Fahrzeug.', 280.00, 90, 60.00, 10, 'Richtpreis Service klein'),
  ('f0f0f0f0-f0f0-f0f0-f0f0-f0f0f0f0f002', '11111111-1111-1111-1111-111111111111', 'radwechsel', 'Radwechsel',
   'Kompletträder wechseln (Sommer/Winter). Keine Reifenmontage auf Felge.', 85.00, 40, 0.00, 20,
   'Nur Räder tauschen – nicht mit Reifenmontage verwechseln'),
  ('f0f0f0f0-f0f0-f0f0-f0f0-f0f0f0f0f003', '11111111-1111-1111-1111-111111111111', 'reifenmontage', 'Reifenwechsel mit Montage',
   'Reifen von der Felge demontieren, neue Reifen montieren und wuchten.', 160.00, 75, 0.00, 30,
   'Montage auf Felge – klar getrennt vom Radwechsel'),
  ('f0f0f0f0-f0f0-f0f0-f0f0-f0f0f0f0f004', '11111111-1111-1111-1111-111111111111', 'reifenhotel', 'Reifenhotel',
   'Einlagerung Kompletträder oder Reifen pro Saison.', 80.00, 20, 0.00, 40, NULL),
  ('f0f0f0f0-f0f0-f0f0-f0f0-f0f0f0f0f005', '11111111-1111-1111-1111-111111111111', 'innenreinigung', 'Innenreinigung',
   'Innenraumreinigung Standard oder Intensiv.', 120.00, 60, 15.00, 50, NULL)
ON CONFLICT (garage_id, code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  guideline_price = EXCLUDED.guideline_price,
  typical_labor_min = EXCLUDED.typical_labor_min,
  typical_parts_cost = EXCLUDED.typical_parts_cost,
  sort_order = EXCLUDED.sort_order,
  notes = EXCLUDED.notes,
  active = TRUE;

-- Alte Seed-Codes angleichen falls vorhanden
UPDATE price_templates SET active = FALSE
WHERE garage_id = '11111111-1111-1111-1111-111111111111'
  AND code NOT IN ('service','radwechsel','reifenmontage','reifenhotel','innenreinigung');

-- Vergleichsfälle Radwechsel (für Spanne ca. 85–95)
INSERT INTO price_comparables (
  id, garage_id, template_code, description, price, performed_at, notes,
  make, model, year, scope_note, labor_minutes, labor_cost, parts_cost, purchase_cost, vehicle_class
) VALUES
  ('c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c001', '11111111-1111-1111-1111-111111111111', 'radwechsel',
   'Radwechsel VW Golf Komplett', 88.00, CURRENT_DATE - 40, NULL,
   'VW', 'Golf', 2019, '4 Kompletträder, Standard-Pkw', 40, 70.00, 0, 0, 'pkw'),
  ('c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c002', '11111111-1111-1111-1111-111111111111', 'radwechsel',
   'Radwechsel Skoda Octavia', 92.00, CURRENT_DATE - 25, NULL,
   'Skoda', 'Octavia', 2021, '4 Kompletträder', 45, 75.00, 0, 0, 'pkw'),
  ('c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c003', '11111111-1111-1111-1111-111111111111', 'radwechsel',
   'Radwechsel Seat Leon', 85.00, CURRENT_DATE - 12, NULL,
   'Seat', 'Leon', 2018, '4 Kompletträder', 35, 65.00, 0, 0, 'pkw'),
  ('c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c004', '11111111-1111-1111-1111-111111111111', 'radwechsel',
   'Radwechsel Audi A4', 95.00, CURRENT_DATE - 8, NULL,
   'Audi', 'A4', 2020, '4 Kompletträder, etwas schwerer', 50, 80.00, 0, 0, 'pkw'),
  ('c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c011', '11111111-1111-1111-1111-111111111111', 'reifenmontage',
   'Reifenmontage VW Golf 4 Stk', 155.00, CURRENT_DATE - 30, NULL,
   'VW', 'Golf', 2019, '4 Reifen demontieren/montieren/wuchten', 80, 120.00, 0, 0, 'pkw'),
  ('c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c012', '11111111-1111-1111-1111-111111111111', 'reifenmontage',
   'Reifenmontage Skoda Octavia', 165.00, CURRENT_DATE - 18, NULL,
   'Skoda', 'Octavia', 2021, '4 Reifen inkl. Wuchten', 85, 130.00, 0, 0, 'pkw'),
  ('c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c021', '11111111-1111-1111-1111-111111111111', 'service',
   'Service klein Golf', 275.00, CURRENT_DATE - 50, NULL,
   'VW', 'Golf', 2019, 'Öl, Filter, Kontrolle', 90, 150.00, 70.00, 55.00, 'pkw'),
  ('c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c022', '11111111-1111-1111-1111-111111111111', 'service',
   'Service klein Octavia', 290.00, CURRENT_DATE - 20, NULL,
   'Skoda', 'Octavia', 2021, 'Öl, Filter, Kontrolle', 95, 160.00, 75.00, 60.00, 'pkw'),
  ('c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c031', '11111111-1111-1111-1111-111111111111', 'reifenhotel',
   'Reifenhotel 4 Kompletträder', 80.00, CURRENT_DATE - 60, NULL,
   'VW', 'Golf', 2019, 'Saisoneinlagerung', 20, 30.00, 0, 0, 'pkw'),
  ('c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c041', '11111111-1111-1111-1111-111111111111', 'innenreinigung',
   'Innenreinigung Standard', 115.00, CURRENT_DATE - 15, NULL,
   'Skoda', 'Octavia', 2021, 'Saugen, Kunststoff, Scheiben', 55, 90.00, 12.00, 8.00, 'pkw')
ON CONFLICT (id) DO NOTHING;

-- Bestehende Offerten-Status auf offen mappen wo entwurf/gesendet
UPDATE offers SET status = 'offen'
WHERE status IN ('entwurf', 'gesendet');
