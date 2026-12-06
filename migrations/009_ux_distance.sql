-- UX: Distanz für Akquise-Filter (km zur Garage)
ALTER TABLE crm_leads ADD COLUMN IF NOT EXISTS distance_km NUMERIC(8,1);
