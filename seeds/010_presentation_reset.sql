-- LOCAL/DEV ONLY – Vorführstand: Gartenbau-Lead frisch «Nicht kontaktiert»
UPDATE crm_leads
SET conversation_status = 'neu',
    status = 'neu',
    follow_up_at = NULL,
    distance_km = 3.2,
    industry = 'Gartenbau',
    city = 'Mellingen',
    email = 'marco.keller@seetal-gartenbau.example.ch',
    updated_at = now()
WHERE id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c104';

DELETE FROM crm_interactions
WHERE lead_id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c104';

DELETE FROM crm_mail_log
WHERE lead_id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c104';

DELETE FROM crm_mail_drafts
WHERE lead_id = 'c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c104';
