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

UPDATE inventory_vehicles
SET reserved_at = now() - interval '2 days'
WHERE id = 'a4a4a4a4-a4a4-a4a4-a4a4-a4a4a4a4a403';

UPDATE garages
SET next_sales_offer_number = 2
WHERE id = '11111111-1111-1111-1111-111111111111'
  AND next_sales_offer_number < 2;
