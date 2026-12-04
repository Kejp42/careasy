-- LOCAL/DEV ONLY – demo rows for 003_crm.sql
-- Applied only with local PGlite after seeds/002_demo.sql.

-- Demo-Leads / Historie
INSERT INTO crm_leads (
  id, garage_id, lead_type, company_name, first_name, last_name, email, phone,
  source, status, conversation_status, industry, need_hint, priority, city, follow_up_at, notes
) VALUES
  (
    'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c101',
    '11111111-1111-1111-1111-111111111111',
    'firma', 'Aargau Bau AG', 'Tom', 'Hug', 'tom.hug@aargau-bau.example.ch', '+41 56 400 10 10',
    'Excel-Import Demo', 'neu', 'neu', 'Bau', 'Flottenservice', 'hoch', 'Baden', NULL, 'Interessent Flotte'
  ),
  (
    'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c102',
    '11111111-1111-1111-1111-111111111111',
    'firma', 'Seetal Gastro GmbH', 'Lia', 'Roth', 'lia.roth@seetal-gastro.example.ch', '+41 56 400 20 20',
    'Messe Demo', 'gesendet', 'antwort_offen', 'Gastro', 'Service + Radwechsel', 'mittel', 'Lenzburg',
    CURRENT_DATE - 1, 'Wiedervorlage fällig'
  ),
  (
    'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c103',
    '11111111-1111-1111-1111-111111111111',
    'privat', NULL, 'Jonas', 'Widmer', 'jonas.widmer@example.ch', '+41 79 555 66 77',
    'Empfehlung', 'interesse', 'interesse', NULL, 'Service Golf', 'niedrig', 'Mellingen', NULL, 'Privatlead'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO crm_mail_drafts (
  id, garage_id, lead_id, subject, body, industry, need_hint, status, reviewed_by, reviewed_at
) VALUES (
  'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d101',
  '11111111-1111-1111-1111-111111111111',
  'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c102',
  'Werkstattpartner für Seetal Gastro GmbH',
  'Guten Tag Frau Roth

Gerne stellen wir Ihnen die Bahnhof Garage Mellingen als Partner für Service und Radwechsel Ihrer Fahrzeuge vor.

Freundliche Grüsse
Bahnhof Garage Mellingen GmbH',
  'Gastro',
  'Service + Radwechsel',
  'gesendet_test',
  'Demo Werkstattleitung',
  now() - interval '3 days'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO crm_mail_log (
  id, garage_id, lead_id, draft_id, direction, to_email, from_email, subject, body, mode, status, conversation_status, matched
) VALUES (
  'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a101',
  '11111111-1111-1111-1111-111111111111',
  'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c102',
  'd1d1d1d1-d1d1-d1d1-d1d1-d1d1d1d1d101',
  'out',
  'lia.roth@seetal-gastro.example.ch',
  'info@bahnhof-garage.ch',
  'Werkstattpartner für Seetal Gastro GmbH',
  'Guten Tag Frau Roth – Testversand (kein Live-Versand).',
  'test',
  'preview',
  'antwort_offen',
  TRUE
) ON CONFLICT (id) DO NOTHING;

INSERT INTO crm_interactions (
  id, garage_id, lead_id, channel, direction, subject, body, status_snapshot
) VALUES (
  'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b101',
  '11111111-1111-1111-1111-111111111111',
  'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c102',
  'mail',
  'out',
  'Werkstattpartner für Seetal Gastro GmbH',
  'Testversand protokolliert',
  'antwort_offen'
) ON CONFLICT (id) DO NOTHING;

-- Unklare Zuordnung (manuell prüfbar)
INSERT INTO crm_mail_log (
  id, garage_id, lead_id, direction, to_email, from_email, subject, body, mode, status, matched, needs_manual_review
) VALUES (
  'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a102',
  '11111111-1111-1111-1111-111111111111',
  NULL,
  'in',
  'info@bahnhof-garage.ch',
  'unbekannt@example.ch',
  'Anfrage Werkstatt',
  'Können Sie uns ein Angebot machen?',
  'test',
  'preview',
  FALSE,
  TRUE
) ON CONFLICT (id) DO NOTHING;

INSERT INTO customer_contacts (
  id, garage_id, customer_id, first_name, last_name, role_title, email, phone, is_primary
) VALUES (
  'cc0cc0cc-cc0c-cc0c-cc0c-cc0cc0cc0c01',
  '11111111-1111-1111-1111-111111111111',
  'cccccccc-cccc-cccc-cccc-ccccccccccc3',
  'Eva',
  'Steiner',
  'Flottenleitung',
  'flotte@mellingen-logistik.ch',
  '+41 56 987 65 43',
  TRUE
) ON CONFLICT (id) DO NOTHING;

INSERT INTO customer_notes (
  id, garage_id, customer_id, body, created_by
) VALUES (
  'e0e0e0e0-e0e0-e0e0-e0e0-e0e0e0e0e001',
  '11111111-1111-1111-1111-111111111111',
  'cccccccc-cccc-cccc-cccc-ccccccccccc3',
  'Stammkunde Flotte – bevorzugt Termine am Morgen.',
  'Demo Werkstattleitung'
) ON CONFLICT (id) DO NOTHING;
