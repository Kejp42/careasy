-- LOCAL/DEV ONLY – demo rows for 007_overhaul_foundation.sql
-- Applied only with local PGlite after seeds/002_demo.sql.

INSERT INTO bank_accounts (
  id, garage_id, label, bank_name, iban, qr_iban, reference_type, payment_terms_days, is_default, approved
) VALUES (
  'b0b0b0b0-b0b0-b0b0-b0b0-b0b0b0b0b001',
  '11111111-1111-1111-1111-111111111111',
  'Hauptkonto PostFinance',
  'PostFinance AG',
  'CH4431999123000889012',
  'CH4431999123000889012',
  'qrr', 30, TRUE, TRUE
) ON CONFLICT (id) DO NOTHING;

INSERT INTO bank_accounts (
  id, garage_id, label, bank_name, iban, qr_iban, reference_type, payment_terms_days, is_default, approved
) VALUES (
  'b0b0b0b0-b0b0-b0b0-b0b0-b0b0b0b0b002',
  '11111111-1111-1111-1111-111111111111',
  'Reservekonto (freigegeben)',
  'UBS Switzerland AG',
  'CH9300762011623852957',
  'CH9300762011623852957',
  'qrr', 30, FALSE, TRUE
) ON CONFLICT (id) DO NOTHING;

INSERT INTO number_series (id, garage_id, code, label, prefix, next_number, pad)
VALUES
  ('70707070-7070-7070-7070-000000000005', '11111111-1111-1111-1111-111111111111', 'offer', 'Offerten', 'OF', 43, 4),
  ('70707070-7070-7070-7070-000000000006', '11111111-1111-1111-1111-111111111111', 'invoice', 'Rechnungen', 'RE', 1006, 4),
  ('70707070-7070-7070-7070-000000000007', '11111111-1111-1111-1111-111111111111', 'work_order', 'Werkstattaufträge', 'WA', 21, 4),
  ('70707070-7070-7070-7070-000000000008', '11111111-1111-1111-1111-111111111111', 'sales_offer', 'Verkaufsofferten', 'VO', 2, 4)
ON CONFLICT (garage_id, code) DO NOTHING;

INSERT INTO message_templates (id, garage_id, channel, code, name, subject, body)
SELECT
  '70707070-7070-7070-7070-000000000001',
  garage_id, 'sms', code, name, NULL, body
FROM sms_templates
WHERE garage_id = '11111111-1111-1111-1111-111111111111'
ON CONFLICT (garage_id, channel, code) DO NOTHING;

INSERT INTO message_templates (id, garage_id, channel, code, name, subject, body)
VALUES
  (
    '70707070-7070-7070-7070-000000000002',
    '11111111-1111-1111-1111-111111111111',
    'mail', 'termin_bestaetigung', 'Terminbestätigung',
    'Terminbestätigung Bahnhof Garage Mellingen',
    E'Guten Tag {{kunde}},\n\nwir bestätigen Ihren Termin am {{termin}} für {{fahrzeug}}.\n\n{{signatur}}'
  ),
  (
    '70707070-7070-7070-7070-000000000003',
    '11111111-1111-1111-1111-111111111111',
    'mail', 'offerte_nachfassen', 'Offerte nachfassen',
    'Ihre Offerte {{nummer}}',
    E'Guten Tag {{kunde}},\n\nkurz die Frage, ob die Offerte {{nummer}} noch aktuell ist. Gerne reservieren wir einen Termin.\n\n{{signatur}}'
  ),
  (
    '70707070-7070-7070-7070-000000000004',
    '11111111-1111-1111-1111-111111111111',
    'sms', 'termin_erinnerung', 'Terminerinnerung',
    NULL,
    'Erinnerung: Termin morgen {{termin}} für {{fahrzeug}}. Bahnhof Garage Mellingen'
  )
ON CONFLICT (garage_id, channel, code) DO NOTHING;

INSERT INTO checkin_tokens (id, garage_id, token, kind, active)
VALUES (
  'c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c001',
  '11111111-1111-1111-1111-111111111111',
  'empfang-mellingen',
  'reception',
  TRUE
) ON CONFLICT (token) DO NOTHING;

-- Demo: eine offene Anmeldung mit Dubletten-Hinweis
INSERT INTO checkins (
  id, garage_id, token_id, first_name, last_name, phone, email, plate, visit_reason, status,
  duplicate_of_customer_id, duplicate_note
) VALUES (
  'd0d0d0d0-d0d0-d0d0-d0d0-d0d0d0d0d001',
  '11111111-1111-1111-1111-111111111111',
  'c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c001',
  'Anna', 'Fischer', '+41 79 111 22 33', 'anna.neu@example.ch', 'AG 123456', 'Service',
  'neu',
  'cccccccc-cccc-cccc-cccc-ccccccccccc1',
  'Gleiche Telefonnummer, andere E-Mail – manuelle Zuordnung nötig'
) ON CONFLICT (id) DO NOTHING;
