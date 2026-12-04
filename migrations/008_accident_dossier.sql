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

UPDATE inventory_vehicles
SET prep_cost = 1850.00, updated_at = now()
WHERE id = 'a8a8a8a8-a8a8-a8a8-a8a8-a8a8a8a8a801';
