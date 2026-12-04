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

-- Alte Seed-Codes angleichen falls vorhanden
UPDATE price_templates SET active = FALSE
WHERE garage_id = '11111111-1111-1111-1111-111111111111'
  AND code NOT IN ('service','radwechsel','reifenmontage','reifenhotel','innenreinigung');

-- Bestehende Offerten-Status auf offen mappen wo entwurf/gesendet
UPDATE offers SET status = 'offen'
WHERE status IN ('entwurf', 'gesendet');
