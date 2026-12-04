-- LOCAL/DEV ONLY – demo rows for 005_inventory.sql
-- Applied only with local PGlite after seeds/002_demo.sql.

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
