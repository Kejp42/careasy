-- Phase 4: Fahrzeugbestand (Verkauf / Aufbereitung)

-- Modul aktivieren
UPDATE garages
SET modules_inventory = TRUE
WHERE id = '11111111-1111-1111-1111-111111111111';

ALTER TABLE garages ADD COLUMN IF NOT EXISTS sales_offer_prefix TEXT NOT NULL DEFAULT 'VO';
ALTER TABLE garages ADD COLUMN IF NOT EXISTS next_sales_offer_number INTEGER NOT NULL DEFAULT 1;

-- Bestand erweitern (Stub aus Phase 1)
ALTER TABLE inventory_vehicles ADD COLUMN IF NOT EXISTS first_registration DATE;
ALTER TABLE inventory_vehicles ADD COLUMN IF NOT EXISTS mileage_km INTEGER;
ALTER TABLE inventory_vehicles ADD COLUMN IF NOT EXISTS prep_cost NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE inventory_vehicles ADD COLUMN IF NOT EXISTS sale_price NUMERIC(12,2);
ALTER TABLE inventory_vehicles ADD COLUMN IF NOT EXISTS vin TEXT;
ALTER TABLE inventory_vehicles ADD COLUMN IF NOT EXISTS color TEXT;
ALTER TABLE inventory_vehicles ADD COLUMN IF NOT EXISTS photos TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE inventory_vehicles ADD COLUMN IF NOT EXISTS acquired_at DATE NOT NULL DEFAULT CURRENT_DATE;
ALTER TABLE inventory_vehicles ADD COLUMN IF NOT EXISTS reserved_at TIMESTAMPTZ;
ALTER TABLE inventory_vehicles ADD COLUMN IF NOT EXISTS sold_at TIMESTAMPTZ;
ALTER TABLE inventory_vehicles ADD COLUMN IF NOT EXISTS sold_price NUMERIC(12,2);
ALTER TABLE inventory_vehicles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Status: in_aufbereitung | verfuegbar | reserviert | verkauft
UPDATE inventory_vehicles
SET status = 'verfuegbar'
WHERE status = 'bestand' OR status IS NULL OR status = '';

-- Verkaufspreis an asking_price angleichen falls leer
UPDATE inventory_vehicles
SET sale_price = asking_price
WHERE sale_price IS NULL AND asking_price IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_inventory_vehicles_garage
  ON inventory_vehicles(garage_id);
CREATE INDEX IF NOT EXISTS idx_inventory_vehicles_status
  ON inventory_vehicles(garage_id, status);

-- Interessenten
CREATE TABLE IF NOT EXISTS inventory_prospects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  inventory_vehicle_id UUID NOT NULL REFERENCES inventory_vehicles(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  first_name TEXT,
  last_name TEXT,
  company_name TEXT,
  email TEXT,
  phone TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'interessiert',
  -- interessiert | probefahrt | offerte | gekauft | abgesagt
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_inventory_prospects_vehicle
  ON inventory_prospects(inventory_vehicle_id);

-- Verkaufsofferten
CREATE TABLE IF NOT EXISTS sales_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  garage_id UUID NOT NULL REFERENCES garages(id) ON DELETE CASCADE,
  inventory_vehicle_id UUID NOT NULL REFERENCES inventory_vehicles(id) ON DELETE CASCADE,
  prospect_id UUID REFERENCES inventory_prospects(id) ON DELETE SET NULL,
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'offen',
  -- offen | angenommen | abgelehnt
  title TEXT NOT NULL,
  sale_price NUMERIC(12,2) NOT NULL,
  vat_rate NUMERIC(5,2) NOT NULL DEFAULT 8.10,
  vat_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  total NUMERIC(12,2) NOT NULL DEFAULT 0,
  tax_regime TEXT NOT NULL DEFAULT 'normal',
  -- normal | differenzbesteuerung | befreit
  notes TEXT,
  offer_date DATE NOT NULL DEFAULT CURRENT_DATE,
  valid_until DATE,
  accepted_at TIMESTAMPTZ,
  rejected_at TIMESTAMPTZ,
  invoice_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (garage_id, number)
);
CREATE INDEX IF NOT EXISTS idx_sales_offers_vehicle
  ON sales_offers(inventory_vehicle_id);

-- Termine: Probefahrt / interne Aufbereitung am Bestandsfahrzeug
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS inventory_vehicle_id UUID REFERENCES inventory_vehicles(id) ON DELETE SET NULL;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS prospect_id UUID REFERENCES inventory_prospects(id) ON DELETE SET NULL;

-- Interne Werkstattaufträge für Bestandsfahrzeuge
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS inventory_vehicle_id UUID REFERENCES inventory_vehicles(id) ON DELETE SET NULL;
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS is_internal BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE work_orders ADD COLUMN IF NOT EXISTS allocated_cost NUMERIC(12,2);

-- Kund/Fahrzeug bei internen Aufträgen optional
ALTER TABLE work_orders ALTER COLUMN customer_id DROP NOT NULL;
ALTER TABLE work_orders ALTER COLUMN vehicle_id DROP NOT NULL;

-- Rechnungen aus Verkaufsofferten (ohne Werkstattauftrag)
ALTER TABLE invoices ALTER COLUMN work_order_id DROP NOT NULL;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS sales_offer_id UUID REFERENCES sales_offers(id) ON DELETE SET NULL;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS inventory_vehicle_id UUID REFERENCES inventory_vehicles(id) ON DELETE SET NULL;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS tax_regime TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS tax_check_done BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS tax_check_notes TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS tax_checked_by TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS tax_checked_at TIMESTAMPTZ;

-- Demo-Bestandsfahrzeuge
INSERT INTO inventory_vehicles (
  id, garage_id, plate, make, model, year, first_registration, mileage_km,
  purchase_price, prep_cost, asking_price, sale_price, status, vin, color,
  photos, acquired_at, notes
) VALUES
  (
    'a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a401',
    '11111111-1111-1111-1111-111111111111',
    'AG 450122', 'Skoda', 'Octavia Combi', 2018,
    '2018-03-15', 98400,
    12500.00, 850.00, 15900.00, 15900.00, 'verfuegbar',
    'TMBJK7NE5J0123456', 'grau',
    ARRAY['/demo/inventory/skoda-octavia.svg'],
    CURRENT_DATE - 28,
    'Scheckheft gepflegt, Winterräder separat'
  ),
  (
    'a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a402',
    '11111111-1111-1111-1111-111111111111',
    'AG 781033', 'VW', 'Golf VII', 2017,
    '2017-09-01', 112300,
    9800.00, 420.00, 12900.00, 12900.00, 'in_aufbereitung',
    'WVWZZZ1KZHW123456', 'weiss',
    ARRAY['/demo/inventory/vw-golf.svg'],
    CURRENT_DATE - 12,
    'Aufbereitung Innenraum + Politur offen'
  ),
  (
    'a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a403',
    '11111111-1111-1111-1111-111111111111',
    'AG 220901', 'Toyota', 'Yaris', 2019,
    '2019-06-20', 54200,
    11200.00, 300.00, 13900.00, 13900.00, 'reserviert',
    'VNKKTUD39K0123456', 'blau',
    ARRAY['/demo/inventory/toyota-yaris.svg'],
    CURRENT_DATE - 45,
    'Reserviert für Probefahrt-Interessentin'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO inventory_prospects (
  id, garage_id, inventory_vehicle_id, first_name, last_name, email, phone, status, notes
) VALUES
  (
    'b4b4b4b4-b4b4-b4b4-b4b4-b4b4b4b4b401',
    '11111111-1111-1111-1111-111111111111',
    'a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a401',
    'Lena', 'Hofmann', 'lena.hofmann@example.ch', '+41 79 555 01 02',
    'interessiert', 'Interesse an Combi, Budget ca. CHF 16k'
  ),
  (
    'b4b4b4b4-b4b4-b4b4-b4b4-b4b4b4b4b402',
    '11111111-1111-1111-1111-111111111111',
    'a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a403',
    'Thomas', 'Widmer', 'thomas.widmer@example.ch', '+41 79 555 88 77',
    'probefahrt', 'Yaris reserviert nach Probefahrt'
  )
ON CONFLICT (id) DO NOTHING;

UPDATE inventory_vehicles
SET reserved_at = now() - interval '2 days'
WHERE id = 'a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a403';

-- Probefahrt im Kalender (heute Nachmittag)
INSERT INTO appointments (
  id, garage_id, customer_id, vehicle_id, employee_id, resource_id,
  inventory_vehicle_id, prospect_id, kind, title,
  starts_at, ends_at, buffer_before_min, buffer_after_min, notes
) VALUES (
  'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c401',
  '11111111-1111-1111-1111-111111111111',
  NULL, NULL,
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2',
  NULL,
  'a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a401',
  'b4b4b4b4-b4b4-b4b4-b4b4-b4b4b4b4b401',
  'probefahrt',
  'Probefahrt Skoda Octavia – Lena Hofmann',
  date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '14 hours',
  date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '15 hours',
  10, 10,
  'Treffpunkt Empfang'
) ON CONFLICT (id) DO NOTHING;

-- Interner Aufbereitungsauftrag + Kalendertermin
INSERT INTO work_orders (
  id, garage_id, offer_id, customer_id, vehicle_id, inventory_vehicle_id,
  number, title, status, invoice_status, is_internal, allocated_cost, notes
) VALUES (
  'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d401',
  '11111111-1111-1111-1111-111111111111',
  NULL, NULL, NULL,
  'a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a402',
  'WA-0020',
  'Aufbereitung VW Golf VII',
  'geplant',
  'keine',
  TRUE,
  420.00,
  'Innenreinigung + Aussenpolitur – Kosten dem Bestand zurechnen'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO appointments (
  id, garage_id, work_order_id, customer_id, vehicle_id, employee_id, resource_id,
  inventory_vehicle_id, kind, title,
  starts_at, ends_at, buffer_before_min, buffer_after_min, notes
) VALUES (
  'c4c4c4c4-c4c4-c4c4-c4c4-c4c4c4c4c402',
  '11111111-1111-1111-1111-111111111111',
  'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d401',
  NULL, NULL,
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2',
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3',
  'a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a402',
  'aufbereitung',
  'Aufbereitung Bestand Golf VII',
  date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '9 hours',
  date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '11 hours',
  0, 15,
  'Intern – Kosten → Bestandsfahrzeug'
) ON CONFLICT (id) DO NOTHING;

-- Offene Verkaufsofferte für Octavia
INSERT INTO sales_offers (
  id, garage_id, inventory_vehicle_id, prospect_id, number, status, title,
  sale_price, vat_rate, vat_total, total, tax_regime, notes, offer_date, valid_until
) VALUES (
  'e4e4e4e4-e4e4-e4e4-e4e4-e4e4e4e4e401',
  '11111111-1111-1111-1111-111111111111',
  'a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a401',
  'b4b4b4b4-b4b4-b4b4-b4b4-b4b4b4b4b401',
  'VO-0001',
  'offen',
  'Verkaufsofferte Skoda Octavia Combi',
  15500.00, 8.10, 1255.50, 16755.50, 'normal',
  'Inkl. MFK neu, ohne Winterräder',
  CURRENT_DATE, CURRENT_DATE + 14
) ON CONFLICT (garage_id, number) DO NOTHING;

UPDATE garages
SET next_sales_offer_number = 2
WHERE id = '11111111-1111-1111-1111-111111111111'
  AND next_sales_offer_number < 2;
