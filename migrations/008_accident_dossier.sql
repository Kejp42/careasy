-- Abnahme C: Unfallakte + Verkaufsdossier Demo (linke Vordertür)

ALTER TABLE sales_dossiers ADD COLUMN IF NOT EXISTS purchase_price NUMERIC(12,2);
ALTER TABLE sales_dossiers ADD COLUMN IF NOT EXISTS total_costs NUMERIC(12,2);
ALTER TABLE sales_dossiers ADD COLUMN IF NOT EXISTS asking_price NUMERIC(12,2);
ALTER TABLE sales_dossiers ADD COLUMN IF NOT EXISTS expected_margin NUMERIC(12,2);
ALTER TABLE sales_dossiers ADD COLUMN IF NOT EXISTS achieved_margin NUMERIC(12,2);
ALTER TABLE sales_dossiers ADD COLUMN IF NOT EXISTS cost_coverage NUMERIC(12,2);
ALTER TABLE sales_dossiers ADD COLUMN IF NOT EXISTS purchase_calc_max_mid NUMERIC(12,2);
ALTER TABLE sales_dossiers ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'entwurf';
-- entwurf | freigegeben | an_offerte
ALTER TABLE sales_dossiers ADD COLUMN IF NOT EXISTS sales_offer_id UUID REFERENCES sales_offers(id) ON DELETE SET NULL;
ALTER TABLE sales_dossiers ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Kosten nur einmal: gleicher Auftrag nicht doppelt an Arbeiten hängen
CREATE UNIQUE INDEX IF NOT EXISTS idx_accident_works_unique_wo
  ON accident_works(garage_id, work_order_id)
  WHERE work_order_id IS NOT NULL;

-- Demo-Bestandsfahrzeug nach Ankauf (Golf mit Türschaden)
INSERT INTO inventory_vehicles (
  id, garage_id, plate, make, model, year, first_registration, mileage_km,
  purchase_price, prep_cost, asking_price, sale_price, status, vin, color,
  photos, acquired_at, notes
) VALUES (
  'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a801',
  '11111111-1111-1111-1111-111111111111',
  'AG 334455', 'VW', 'Golf VII', 2016,
  '2016-05-10', 118000,
  7500.00, 0.00, 12900.00, 12900.00, 'in_aufbereitung',
  'WVWZZZ1KZGW998877', 'weiss',
  ARRAY['/demo/inventory/vw-golf.svg', '/demo/unfall/tuer-vorher.svg'],
  CURRENT_DATE - 5,
  'Ankauf nach Kalkulation (max. mittel CHF 7500). Linke Vordertür dok.'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO purchase_candidates (
  id, garage_id, make, model, year, mileage_km, plate, vin, asking_price,
  seller_name, damage_notes,
  transport_cost, parts_cost, labor_cost, external_cost, prep_cost, other_cost, reserve, target_margin,
  expected_sale_low, expected_sale_mid, expected_sale_high,
  max_buy_conservative, max_buy_mid, max_buy_optimistic,
  decision, decision_note, inventory_vehicle_id, status
) VALUES (
  'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a810',
  '11111111-1111-1111-1111-111111111111',
  'VW', 'Golf VII', 2016, 118000, 'AG 334455', 'WVWZZZ1KZGW998877', 8000.00,
  'Privatverkäufer Demo', 'Linke Vordertür Delle/Lack',
  0, 2500, 1000, 0, 2000, 0, 0, 0,
  12000, 13000, 14000,
  6500, 7500, 8500,
  'kaufen', 'Nach Prüfung: Limit mittel CHF 7500, Kauf zu 7500',
  'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a801', 'uebernommen'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO accident_cases (
  id, garage_id, inventory_vehicle_id, purchase_candidate_id, title, event_date, source, status, open_questions
) VALUES (
  'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a820',
  '11111111-1111-1111-1111-111111111111',
  'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a801',
  'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a810',
  'Unfallakte Golf VII – linke Vordertür',
  CURRENT_DATE - 40,
  'Parkrempler / Vorbesitzer',
  'in_reparatur',
  'Innenverkleidung auf Risse prüfen? Ersatzteil Farbe exakt?'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO accident_parts (
  id, garage_id, accident_case_id, part_name, position_note, condition_note, open_question
) VALUES (
  'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a821',
  '11111111-1111-1111-1111-111111111111',
  'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a820',
  'Vordertür links',
  'Fahrerseite aussen, Höhe Griff',
  'Delle + Lackkratzer, Rahmen ok',
  'Farbe exakt abgleichen'
) ON CONFLICT (id) DO NOTHING;

-- Interner Auftrag für Türreparatur (Kostenquelle einmal)
INSERT INTO work_orders (
  id, garage_id, inventory_vehicle_id, number, title, status, invoice_status,
  is_internal, allocated_cost, notes
) VALUES (
  'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a830',
  '11111111-1111-1111-1111-111111111111',
  'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a801',
  'WA-0021',
  'Reparatur linke Vordertür Golf Ankauf',
  'in_arbeit',
  'keine',
  TRUE,
  1850.00,
  'Kosten dem Bestandsfahrzeug zurechnen – Beleg einmal in Unfallakte'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO accident_works (
  id, garage_id, accident_case_id, work_order_id, work_date, description,
  parts_cost, material_cost, labor_hours, labor_rate, external_invoice,
  estimated, photo_before, photo_after
) VALUES
  (
    'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a831',
    '11111111-1111-1111-1111-111111111111',
    'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a820',
    'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a830',
    CURRENT_DATE - 2,
    'Tür richten, spachteln, lackieren (aus Auftrag WA-0021)',
    420.00, 180.00, 8.0, 125.00, 0,
    FALSE,
    '/demo/unfall/tuer-vorher.svg',
    '/demo/unfall/tuer-nachher.svg'
  ),
  (
    'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a832',
    '11111111-1111-1111-1111-111111111111',
    'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a820',
    NULL,
    CURRENT_DATE - 1,
    'Fremd: Scheibendichtung ersetzen',
    0, 0, 0, 0, 250.00,
    FALSE,
    NULL,
    NULL
  ),
  (
    'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a833',
    '11111111-1111-1111-1111-111111111111',
    'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a820',
    NULL,
    CURRENT_DATE,
    'Innenverkleidung prüfen (Schätzung)',
    80.00, 0, 1.0, 125.00, 0,
    TRUE,
    NULL,
    NULL
  )
ON CONFLICT (id) DO NOTHING;

-- Verkaufsdossier: Einkauf 7500, Kosten aus Arbeiten, Angebot 12900
-- Arbeit 1: 420+180+8*125 = 1600; Fremd 250; Schätzung 80+125=205 → total actual ohne Schätzung = 1850; mit Schätzung 2055
INSERT INTO sales_dossiers (
  id, garage_id, inventory_vehicle_id, accident_case_id,
  public_summary, internal_notes,
  purchase_price, total_costs, asking_price, expected_margin, achieved_margin, cost_coverage,
  purchase_calc_max_mid, status, approved_version
) VALUES (
  'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a840',
  '11111111-1111-1111-1111-111111111111',
  'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a801',
  'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a820',
  E'Schäden: Linke Vordertür (Parkrempler) fachgerecht repariert und lackiert.\nArbeiten dokumentiert inkl. Vorher/Nachher.\nOffen: Innenverkleidung Sichtprüfung bei Übergabe.',
  E'Intern: Einkauf 7500 (Ankaufskalkulation max. mittel). Ist-Kosten Tür 1850 + geschätzt 205. Margen nicht öffentlich.',
  7500.00, 1850.00, 12900.00, 3550.00, NULL, 11050.00,
  7500.00, 'entwurf', NULL
) ON CONFLICT (id) DO NOTHING;

UPDATE inventory_vehicles
SET prep_cost = 1850.00, updated_at = now()
WHERE id = 'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a801';
