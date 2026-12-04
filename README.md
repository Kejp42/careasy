# Bahnhof Garage Mellingen – Werkstatt-App

Deutschsprachige Multi-Garage-Web-App (Phase 1 Werkstatt + Phase 2 CRM/Akquise) für die Bahnhof Garage Mellingen GmbH.

## Stack

- Next.js + TypeScript + Tailwind
- PostgreSQL über `DATABASE_URL` (Publish) bzw. lokales PGlite (`data/pglite`)
- Session-Login (JWT-Cookie), alle Geschäftsdaten mit `garage_id`

## Demo-Login (nur lokal / Dev)

Lokal lädt `seeds/002_demo.sql` automatisch (nicht in Produktion):

- E-Mail: `demo@bahnhof-garage.ch`
- Passwort: `demo1234`

SMS und Mail laufen nur im **Testmodus** (Vorschau/Protokoll, kein Live-Versand).

## Produktion / Publish

- Schema-Migrationen ohne Demo-Seed; kein vorgefertigtes Admin-Passwort
- Ersten Admin unter `/setup` anlegen (nur wenn noch keine Benutzer existieren)
- `AUTH_SECRET` als App-Secret setzen

## Lokal starten

```bash
npm install
npm run dev
```

App: [http://127.0.0.1:3000](http://127.0.0.1:3000)

## Abnahme 1 – Ablauf

1. Einloggen
2. Kunde und Fahrzeug unter **Kunden** anlegen
3. **Offerten → Neue Offerte** erstellen, PDF laden, **Annehmen → Werkstattauftrag**
4. Auftrag auf **Abholbereit** setzen → SMS-Vorschau → Test-SMS protokollieren
5. **Rechnung als Entwurf** → PDF mit Schweizer QR-Zahlteil

## Abnahme 2 – CRM / Akquise

1. **CRM → Excel importieren** (Demo: `/demo/firmenliste-akquise.xlsx`) – Vorschau + Dubletten
2. Lead öffnen → Akquise-Mail-Entwurf → Team-Prüfung → Testversand
3. Testantwort zuordnen (Status) bzw. **Posteingang** für unklare Mails; Wiedervorlage auf CRM-Start
4. **Kunden**-Detail: Ansprechpartner + Historie (Termine, Aufträge, Mails, SMS, Offerten, Rechnungen, Notizen)
5. **Zusage → Kunde** (Verlauf erhalten), optional Offerte

## Abnahme 3 – Offertenpreise

1. **Vorlagen:** Service, Radwechsel, Reifenmontage, Reifenhotel, Innenreinigung
2. Neue Offerte mit Preisvorschlag aus Vergleichsfällen oder Richtpreis (dünne Datenlage)
3. «KI nicht verbunden» wenn kein Garage-KI-Konto; finaler Preis manuell; Vorschlag eingefroren
4. Annehmen → Auftrag; Zusatzarbeiten-Freigabe separat am Auftrag

## Abnahme 4 – Fahrzeugbestand

1. Modul **Bestand** (aktivierbar): Fotos, Marke, Modell, Erstzulassung, km, Einkauf, Aufbereitung, Verkauf
2. Status In Aufbereitung / Verfügbar / Reserviert / Verkauft · Standtage · Marge
3. Interessenten, Probefahrten und Verkaufsofferten am Fahrzeug
4. Probefahrt und interne Aufbereitung im Kalender
5. Angenommene Verkaufsofferte → Rechnungsentwurf; Steuerprüfung vor Ausstellung
6. Interne Werkstattaufträge: Kosten dem Bestandsfahrzeug zurechnen

## Abnahme 5 – Assistent / KI

1. **Assistent:** Kapazitäts-, Termin- und Offerten-Fragen mit Erklärung + Schritten
2. **Umsatzvorschläge** (Reinigung Firma, offene Offerten, Pneu/Reifenhotel, Ofri/Renovero-Links)
3. Priorisierung nach Kapazität, Entfernung, Umsatz; Deckungsbeitrag nur mit Kostendaten
4. Entwürfe (SMS/Mail/Umbuchung/Offerte/Rechnung) nur nach Mitarbeiter-Freigabe
5. Einstellungen: Anbieter (xAI zuerst), Modell, verschlüsselter API-Schlüssel, Test, Limit
6. **KI aus:** Werkstattablauf bleibt nutzbar; Anzeige «KI nicht verbunden»

## Überarbeitung

- **Heute** als Arbeitsliste mit Direktaktionen
- Zentrale Einstellungen (Garage, Bank, Team, Katalog, Texte, Audit)
- QR-Anmeldungen + Dubletten, Ausweis-Scan, Ankaufskalkulation
- Rechnungs-Snapshots (ausgestellte Docs behalten Originalwerte)

## Publish

- `cursor-app.json` deklariert Postgres
- Build führt `scripts/migrate.mjs` aus (Schema only, ohne `seeds/`)
- Ersteinrichtung über `/setup`
