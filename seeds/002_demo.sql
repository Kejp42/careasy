-- LOCAL/DEV ONLY – wird von scripts/migrate.mjs (Produktion) nicht ausgeführt.
-- Demo-Daten: Bahnhof Garage Mellingen GmbH (Schweiz)
-- Login: demo@bahnhof-garage.ch / demo1234


INSERT INTO garages (
  id, name, legal_name, street, zip, city, country, phone, email,
  mwst_number, iban, bank_name, invoice_prefix, offer_prefix,
  next_invoice_number, next_offer_number, default_vat_rate,
  modules_crm, modules_inventory, modules_ai
) VALUES (
  '11111111-1111-1111-1111-111111111111',
  'Bahnhof Garage Mellingen',
  'Bahnhof Garage Mellingen GmbH',
  'Bahnhofstrasse 12',
  '5507',
  'Mellingen',
  'CH',
  '+41 56 123 45 67',
  'info@bahnhof-garage.ch',
  'CHE-123.456.789 MWST',
  'CH4431999123000889012',
  'PostFinance AG',
  'RE',
  'OF',
  1005,
  42,
  8.10,
  TRUE,
  TRUE,
  TRUE
);

INSERT INTO users (id, email, password_hash, full_name) VALUES (
  '22222222-2222-2222-2222-222222222222',
  'demo@bahnhof-garage.ch',
  '$2b$10$.n7lHxOSmuJTEngGnVujPuoBLGwas0vP2F1ntoEyBPx9ytgdhMYEW',
  'Demo Werkstattleitung'
);

INSERT INTO garage_memberships (id, garage_id, user_id, role) VALUES (
  '33333333-3333-3333-3333-333333333333',
  '11111111-1111-1111-1111-111111111111',
  '22222222-2222-2222-2222-222222222222',
  'admin'
);

INSERT INTO employees (id, garage_id, full_name, role_title, qualifications, work_start, work_end) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', '11111111-1111-1111-1111-111111111111', 'Marco Keller', 'Mechaniker', ARRAY['service','diagnose','reifen'], '07:30', '17:00'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', '11111111-1111-1111-1111-111111111111', 'Sara Brunner', 'Mechanikerin', ARRAY['service','karosserie','reinigung'], '07:30', '16:30'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', '11111111-1111-1111-1111-111111111111', 'Luca Meier', 'Lernender', ARRAY['service','reifen'], '08:00', '17:00');

INSERT INTO resources (id, garage_id, name, resource_type) VALUES
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', '11111111-1111-1111-1111-111111111111', 'Hebebühne 1', 'hebebuehne'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', '11111111-1111-1111-1111-111111111111', 'Hebebühne 2', 'hebebuehne'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3', '11111111-1111-1111-1111-111111111111', 'Reinigungsplatz', 'reinigungsplatz');

INSERT INTO customers (id, garage_id, customer_type, first_name, last_name, email, phone, street, zip, city) VALUES
  ('cccccccc-cccc-cccc-cccc-ccccccccccc1', '11111111-1111-1111-1111-111111111111', 'privat', 'Anna', 'Fischer', 'anna.fischer@example.ch', '+41 79 111 22 33', 'Seeweg 4', '5506', 'Mägenwil'),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc2', '11111111-1111-1111-1111-111111111111', 'privat', 'Peter', 'Frei', 'peter.frei@example.ch', '+41 79 222 33 44', 'Dorfstrasse 8', '5507', 'Mellingen'),
  ('cccccccc-cccc-cccc-cccc-ccccccccccc3', '11111111-1111-1111-1111-111111111111', 'firma', NULL, NULL, 'flotte@mellingen-logistik.ch', '+41 56 987 65 43', 'Industriepark 2', '5507', 'Mellingen');

UPDATE customers SET company_name = 'Mellingen Logistik AG' WHERE id = 'cccccccc-cccc-cccc-cccc-ccccccccccc3';

INSERT INTO vehicles (id, garage_id, customer_id, plate, make, model, year, mileage_km, color) VALUES
  ('dddddddd-dddd-dddd-dddd-ddddddddddd1', '11111111-1111-1111-1111-111111111111', 'cccccccc-cccc-cccc-cccc-ccccccccccc1', 'AG 123456', 'VW', 'Golf', 2019, 78500, 'weiss'),
  ('dddddddd-dddd-dddd-dddd-ddddddddddd2', '11111111-1111-1111-1111-111111111111', 'cccccccc-cccc-cccc-cccc-ccccccccccc2', 'AG 654321', 'Skoda', 'Octavia', 2021, 42300, 'grau'),
  ('dddddddd-dddd-dddd-dddd-ddddddddddd3', '11111111-1111-1111-1111-111111111111', 'cccccccc-cccc-cccc-cccc-ccccccccccc3', 'AG 998877', 'Mercedes', 'Sprinter', 2020, 152000, 'silber');

INSERT INTO offers (id, garage_id, customer_id, vehicle_id, number, status, title, valid_until, subtotal, vat_total, total, accepted_at) VALUES
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1', '11111111-1111-1111-1111-111111111111', 'cccccccc-cccc-cccc-cccc-ccccccccccc1', 'dddddddd-dddd-dddd-dddd-ddddddddddd1', 'OF-0040', 'angenommen', 'Service inkl. Ölwechsel', CURRENT_DATE + 14, 380.00, 30.78, 410.78, now() - interval '2 days'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee2', '11111111-1111-1111-1111-111111111111', 'cccccccc-cccc-cccc-cccc-ccccccccccc2', 'dddddddd-dddd-dddd-dddd-ddddddddddd2', 'OF-0041', 'entwurf', 'Bremsbeläge vorne', CURRENT_DATE + 21, 420.00, 34.02, 454.02, NULL);

INSERT INTO offer_items (id, offer_id, garage_id, position, description, quantity, unit, unit_price, vat_rate, line_total) VALUES
  ('e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1', '11111111-1111-1111-1111-111111111111', 1, 'Service klein inkl. Öl und Filter', 1, 'Pauschale', 280.00, 8.10, 280.00),
  ('e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e2', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1', '11111111-1111-1111-1111-111111111111', 2, 'Zusatzkontrolle Fahrwerk', 1, 'Std', 100.00, 8.10, 100.00),
  ('e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e1', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee2', '11111111-1111-1111-1111-111111111111', 1, 'Bremsbeläge vorne ersetzen', 1, 'Pauschale', 420.00, 8.10, 420.00);

INSERT INTO work_orders (id, garage_id, offer_id, customer_id, vehicle_id, number, title, status, invoice_status, needs_approval, planned_pickup_at, follow_up_due) VALUES
  ('ffffffff-ffff-ffff-ffff-fffffffffff1', '11111111-1111-1111-1111-111111111111', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeee1', 'cccccccc-cccc-cccc-cccc-ccccccccccc1', 'dddddddd-dddd-dddd-dddd-ddddddddddd1', 'WA-0018', 'Service inkl. Ölwechsel', 'in_arbeit', 'keine', FALSE, date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '16 hours', NULL),
  ('ffffffff-ffff-ffff-ffff-fffffffffff2', '11111111-1111-1111-1111-111111111111', NULL, 'cccccccc-cccc-cccc-cccc-ccccccccccc2', 'dddddddd-dddd-dddd-dddd-ddddddddddd2', 'WA-0019', 'Diagnose Check-Engine', 'wartet_freigabe', 'keine', TRUE, date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '17 hours', CURRENT_DATE),
  ('ffffffff-ffff-ffff-ffff-fffffffffff3', '11111111-1111-1111-1111-111111111111', NULL, 'cccccccc-cccc-cccc-cccc-ccccccccccc3', 'dddddddd-dddd-dddd-dddd-ddddddddddd3', 'WA-0017', 'Radwechsel Sommer', 'abholbereit', 'keine', FALSE, date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '15 hours 30 minutes', NULL),
  ('ffffffff-ffff-ffff-ffff-fffffffffff4', '11111111-1111-1111-1111-111111111111', NULL, 'cccccccc-cccc-cccc-cccc-ccccccccccc1', 'dddddddd-dddd-dddd-dddd-ddddddddddd1', 'WA-0016', 'Klimaservice', 'abgeholt', 'offen', FALSE, now() - interval '1 day', NULL);

-- Termine heute (Europe/Zurich relative via now())
INSERT INTO appointments (id, garage_id, work_order_id, customer_id, vehicle_id, employee_id, resource_id, kind, title, starts_at, ends_at, buffer_before_min, buffer_after_min) VALUES
  ('a0a0a0a0-a0a0-a0a0-a0a0-a0a0a0a0a001', '11111111-1111-1111-1111-111111111111', 'ffffffff-ffff-ffff-ffff-fffffffffff1', 'cccccccc-cccc-cccc-cccc-ccccccccccc1', 'dddddddd-dddd-dddd-dddd-ddddddddddd1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'annahme', 'Annahme Fischer Golf', date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '8 hours', date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '8 hours 30 minutes', 0, 15),
  ('a0a0a0a0-a0a0-a0a0-a0a0-a0a0a0a0a002', '11111111-1111-1111-1111-111111111111', 'ffffffff-ffff-ffff-ffff-fffffffffff1', 'cccccccc-cccc-cccc-cccc-ccccccccccc1', 'dddddddd-dddd-dddd-dddd-ddddddddddd1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'arbeit', 'Service Golf', date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '9 hours', date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '12 hours', 15, 15),
  ('a0a0a0a0-a0a0-a0a0-a0a0-a0a0a0a0a003', '11111111-1111-1111-1111-111111111111', 'ffffffff-ffff-ffff-ffff-fffffffffff1', 'cccccccc-cccc-cccc-cccc-ccccccccccc1', 'dddddddd-dddd-dddd-dddd-ddddddddddd1', NULL, NULL, 'abholung', 'Abholung Fischer', date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '16 hours', date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '16 hours 20 minutes', 0, 0),
  ('a0a0a0a0-a0a0-a0a0-a0a0-a0a0a0a0a004', '11111111-1111-1111-1111-111111111111', 'ffffffff-ffff-ffff-ffff-fffffffffff2', 'cccccccc-cccc-cccc-cccc-ccccccccccc2', 'dddddddd-dddd-dddd-dddd-ddddddddddd2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 'arbeit', 'Diagnose Octavia', date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '10 hours', date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '13 hours', 15, 15),
  ('a0a0a0a0-a0a0-a0a0-a0a0-a0a0a0a0a005', '11111111-1111-1111-1111-111111111111', 'ffffffff-ffff-ffff-ffff-fffffffffff3', 'cccccccc-cccc-cccc-cccc-ccccccccccc3', 'dddddddd-dddd-dddd-dddd-ddddddddddd3', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3', 'abholung', 'Abholung Sprinter', date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '15 hours 30 minutes', date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '15 hours 50 minutes', 0, 0),
  -- Doppelbuchung Hebebühne 1 absichtlich (Konflikt sichtbar)
  ('a0a0a0a0-a0a0-a0a0-a0a0-a0a0a0a0a006', '11111111-1111-1111-1111-111111111111', 'ffffffff-ffff-ffff-ffff-fffffffffff2', 'cccccccc-cccc-cccc-cccc-ccccccccccc2', 'dddddddd-dddd-dddd-dddd-ddddddddddd2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'arbeit', 'Konflikt Hebebühne 1', date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '10 hours 30 minutes', date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '11 hours 30 minutes', 0, 15);

INSERT INTO absences (id, garage_id, employee_id, starts_at, ends_at, reason) VALUES
  ('ab0a0a0a-ab0a-ab0a-ab0a-ab0a0a0a0a01', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '12 hours', date_trunc('day', now() AT TIME ZONE 'Europe/Zurich') AT TIME ZONE 'Europe/Zurich' + interval '13 hours', 'Pause / Schule');

INSERT INTO sms_templates (id, garage_id, code, name, body) VALUES
  ('50505050-5050-5050-5050-505050505001', '11111111-1111-1111-1111-111111111111', 'abholbereit', 'Abholbereit', 'Guten Tag {{kunde}}, Ihr Fahrzeug {{kennzeichen}} ist bei der Bahnhof Garage Mellingen abholbereit. Freundliche Grüsse');

INSERT INTO price_templates (id, garage_id, code, name, guideline_price, notes) VALUES
  ('60606060-6060-6060-6060-606060606001', '11111111-1111-1111-1111-111111111111', 'service', 'Service', 280.00, 'Richtpreis Phase 3'),
  ('60606060-6060-6060-6060-606060606002', '11111111-1111-1111-1111-111111111111', 'radwechsel', 'Radwechsel', 80.00, 'Richtpreis Phase 3');

INSERT INTO ai_settings (garage_id, enabled, provider) VALUES
  ('11111111-1111-1111-1111-111111111111', FALSE, 'xai');
