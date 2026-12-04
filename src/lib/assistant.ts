import {
  addMinutes,
  areIntervalsOverlapping,
  endOfWeek,
  format,
  parseISO,
  startOfDay,
  startOfWeek,
} from "date-fns";
import { fromZonedTime, toZonedTime } from "date-fns-tz";
import { getAiStatus } from "./ai";
import { effectiveInterval, isPickupAtRisk, type AppointmentRow } from "./calendar";
import { sql } from "./db";
import { TZ, customerDisplayName, formatChf, formatDateTime } from "./format";

export type AssistantAnswer = {
  question: string;
  kiConnected: boolean;
  kiBanner: string;
  mode: "deterministic" | "ki";
  headline: string;
  explanation: string;
  steps: string[];
  links: Array<{ href: string; label: string }>;
  data?: Record<string, unknown>;
};

export type RevenueSuggestion = {
  id: string;
  category: string;
  title: string;
  rationale: string;
  estimatedRevenue: number | null;
  contributionMargin: number | null;
  capacityFit: "gut" | "knapp" | "eng";
  distanceKm: number | null;
  priorityScore: number;
  basis: string[];
  href: string;
  external: boolean;
};

function asDate(value: string | Date): Date {
  if (value instanceof Date) return value;
  return parseISO(String(value));
}

async function loadDayContext(garageId: string, dayLocal: Date) {
  const rangeStart = fromZonedTime(startOfDay(dayLocal), TZ);
  const rangeEnd = fromZonedTime(
    addMinutes(startOfDay(dayLocal), 24 * 60),
    TZ,
  );

  const employees = await sql<{
    id: string;
    full_name: string;
    qualifications: string[];
    work_start: string;
    work_end: string;
  }>(
    `select id, full_name, qualifications, work_start::text, work_end::text
     from employees where garage_id = $1 and active = true`,
    [garageId],
  );

  const resources = await sql<{ id: string; name: string; resource_type: string }>(
    `select id, name, resource_type from resources where garage_id = $1 and active = true`,
    [garageId],
  );

  const appointments = await sql<
    AppointmentRow & { employee_name: string | null; work_status: string | null }
  >(
    `select a.*, e.full_name as employee_name, w.status as work_status
     from appointments a
     left join employees e on e.id = a.employee_id
     left join work_orders w on w.id = a.work_order_id
     where a.garage_id = $1 and a.starts_at < $3 and a.ends_at > $2
     order by a.starts_at`,
    [garageId, rangeStart.toISOString(), rangeEnd.toISOString()],
  );

  return { employees, resources, appointments, rangeStart, rangeEnd };
}

function parseTimeOnDay(dayLocal: Date, timeStr: string): Date {
  const [hh, mm] = String(timeStr).slice(0, 5).split(":").map(Number);
  return fromZonedTime(
    new Date(dayLocal.getFullYear(), dayLocal.getMonth(), dayLocal.getDate(), hh || 0, mm || 0),
    TZ,
  );
}

/** Freie Slots für Dauer (Min.) anhand Personal + Ressource. */
export function findFreeSlots(opts: {
  dayLocal: Date;
  durationMin: number;
  employees: Array<{
    id: string;
    full_name: string;
    work_start: string;
    work_end: string;
    qualifications?: string[];
  }>;
  resources: Array<{ id: string; name: string; resource_type: string }>;
  appointments: AppointmentRow[];
  preferQualification?: string;
}): Array<{
  start: Date;
  end: Date;
  employeeName: string;
  resourceName: string;
}> {
  const slots: Array<{
    start: Date;
    end: Date;
    employeeName: string;
    resourceName: string;
  }> = [];
  const lifts = opts.resources.filter((r) => r.resource_type === "hebebuehne");
  const resources = lifts.length ? lifts : opts.resources;

  for (const emp of opts.employees) {
    if (
      opts.preferQualification &&
      emp.qualifications &&
      emp.qualifications.length &&
      !emp.qualifications.includes(opts.preferQualification)
    ) {
      continue;
    }
    const workStart = parseTimeOnDay(opts.dayLocal, emp.work_start);
    const workEnd = parseTimeOnDay(opts.dayLocal, emp.work_end);
    for (const res of resources) {
      let cursor = workStart;
      while (addMinutes(cursor, opts.durationMin) <= workEnd) {
        const candidate = {
          start: cursor,
          end: addMinutes(cursor, opts.durationMin),
        };
        const conflict = opts.appointments.some((a) => {
          const sameEmp = a.employee_id === emp.id;
          const sameRes = a.resource_id === res.id;
          if (!sameEmp && !sameRes) return false;
          const iv = effectiveInterval(a);
          return areIntervalsOverlapping(
            { start: candidate.start, end: candidate.end },
            { start: iv.start, end: iv.end },
            { inclusive: false },
          );
        });
        if (!conflict) {
          slots.push({
            start: candidate.start,
            end: candidate.end,
            employeeName: emp.full_name,
            resourceName: res.name,
          });
          break; // first free slot per emp+resource
        }
        cursor = addMinutes(cursor, 30);
      }
    }
  }
  return slots.sort((a, b) => a.start.getTime() - b.start.getTime());
}

export async function answerAssistantQuestion(
  garageId: string,
  question: string,
): Promise<AssistantAnswer> {
  const ai = await getAiStatus(garageId);
  const q = question.trim().toLowerCase();
  const nowLocal = toZonedTime(new Date(), TZ);
  const ctx = await loadDayContext(garageId, nowLocal);

  const base = {
    question,
    kiConnected: ai.connected,
    kiBanner: ai.banner,
    mode: "deterministic" as const,
  };

  // Kapazität / 2h Service
  if (
    q.includes("kapazit") ||
    q.includes("frei") ||
    (q.includes("service") && (q.includes("stunde") || q.includes("2") || q.includes("zwei"))) ||
    q.includes("termin")
  ) {
    const duration = q.includes("3") ? 180 : q.includes("1") && !q.includes("2") ? 60 : 120;
    const slots = findFreeSlots({
      dayLocal: nowLocal,
      durationMin: duration,
      employees: ctx.employees,
      resources: ctx.resources,
      appointments: ctx.appointments,
      preferQualification: "service",
    });
    const steps = slots.length
      ? [
          `Termin ${formatDateTime(slots[0].start)}–${format(toZonedTime(slots[0].end, TZ), "HH:mm")} bei ${slots[0].employeeName} / ${slots[0].resourceName} eintragen`,
          "Kunde/Fahrzeug wählen und Auftrag «Service» anlegen",
          "Puffer vor/nach dem Slot prüfen (Konfliktwarnung im Kalender)",
        ]
      : [
          "Kalender öffnen und alternative Tage prüfen",
          "Kürzeren Slot anbieten oder zweiten Mechaniker einplanen",
          "Optional: Umbuchungs-Entwurf im Assistenten vorbereiten lassen (Freigabe nötig)",
        ];
    return {
      ...base,
      headline: slots.length
        ? `Ja – ca. ${duration / 60} h Service heute möglich`
        : `Heute keine freien ${duration / 60} h für Service`,
      explanation: slots.length
        ? `Aus Personalzeiten, Qualifikation «service» und Hebebühnenbelegung ergeben sich ${slots.length} passende Fenster. Erster Vorschlag: ${formatDateTime(slots[0].start)} (${slots[0].employeeName}, ${slots[0].resourceName}).`
        : `Alle aktiven Mitarbeitenden und Hebebühnen sind in den Arbeitszeiten mit Terminen (+Puffer) belegt. Grundlage: ${ctx.employees.length} MA, ${ctx.resources.length} Ressourcen, ${ctx.appointments.length} Termine heute.`,
      steps,
      links: [
        { href: "/kalender", label: "Kalender öffnen" },
        { href: "/offerten/neu?template=service", label: "Service-Offerte" },
      ],
      data: {
        durationMin: duration,
        freeSlots: slots.slice(0, 5).map((s) => ({
          start: s.start.toISOString(),
          employee: s.employeeName,
          resource: s.resourceName,
        })),
      },
    };
  }

  // Gefährdete Abholungen
  if (q.includes("abhol") || q.includes("gefährd")) {
    const atRisk = ctx.appointments.filter((a) => isPickupAtRisk(a));
    return {
      ...base,
      headline:
        atRisk.length > 0
          ? `${atRisk.length} Abholung(en) gefährdet`
          : "Keine gefährdeten Abholungen in der aktuellen Ansicht",
      explanation:
        atRisk.length > 0
          ? "Abholungen gelten als gefährdet, wenn der zugehörige Auftrag noch nicht «abholbereit/abgeholt» ist und die Abholung in ≤ 4 Stunden liegt."
          : "Keine Abholungstermine mit Risiko-Kriterium in den heutigen Terminen.",
      steps:
        atRisk.length > 0
          ? [
              "Aufträge priorisieren und Status auf abholbereit setzen",
              "Kunde per Test-SMS informieren (kein Live-Versand)",
              "Abholung verschieben → Umbuchungs-Entwurf zur Freigabe",
            ]
          : ["Kalender auf Konflikte prüfen", "Heute-Board für Abholbereit nutzen"],
      links: [
        { href: "/heute", label: "Heute-Board" },
        { href: "/kalender", label: "Kalender" },
      ],
      data: {
        atRisk: atRisk.map((a) => ({
          id: a.id,
          title: a.title,
          starts_at: a.starts_at,
          status: a.work_status,
        })),
      },
    };
  }

  // Offene Offerten
  if (q.includes("offerte")) {
    const weekStart = startOfWeek(nowLocal, { weekStartsOn: 1 });
    const weekEnd = endOfWeek(nowLocal, { weekStartsOn: 1 });
    const offers = await sql<{
      id: string;
      number: string;
      title: string;
      status: string;
      total: string;
      offer_date: string | null;
      created_at: string;
    }>(
      `select id, number, title, status, total, offer_date::text, created_at::text
       from offers
       where garage_id = $1
         and status in ('offen','entwurf','gesendet')
         and coalesce(offer_date, created_at::date) >= $2::date
         and coalesce(offer_date, created_at::date) <= $3::date
       order by coalesce(offer_date, created_at::date)`,
      [
        garageId,
        format(weekStart, "yyyy-MM-dd"),
        format(weekEnd, "yyyy-MM-dd"),
      ],
    );
    return {
      ...base,
      headline:
        offers.length > 0
          ? `${offers.length} offene Offerte(n) diese Woche`
          : "Keine offenen Offerten in dieser Woche",
      explanation:
        offers.length > 0
          ? offers
              .map((o) => `${o.number} «${o.title}» · ${formatChf(o.total)} · ${o.status}`)
              .join("; ")
          : "Filter: Status offen/entwurf/gesendet und Offerten-Datum in der laufenden Kalenderwoche.",
      steps: [
        "Offerten nachfassen oder Assistent-Entwurf freigeben",
        "Bei Interesse Termin in freier Kapazität legen",
        "Angenommen → Werkstattauftrag",
      ],
      links: [
        { href: "/offerten", label: "Offerten" },
        { href: "/assistent", label: "Umsatzvorschläge" },
      ],
      data: { offers },
    };
  }

  // Fallback Übersicht
  const free = findFreeSlots({
    dayLocal: nowLocal,
    durationMin: 60,
    employees: ctx.employees,
    resources: ctx.resources,
    appointments: ctx.appointments,
  });
  return {
    ...base,
    headline: "Werkstattlage (Kurzüberblick)",
    explanation: `Heute ${ctx.appointments.length} Termine, ${ctx.employees.length} aktive Mitarbeitende, ${free.length} freie 1h-Fenster erkannt. Stellen Sie Fragen zu Kapazität, Abholungen oder Offerten.`,
    steps: [
      "Beispiel: «Haben wir heute zwei Stunden für einen Service frei?»",
      "Beispiel: «Welche Abholungen sind gefährdet?»",
      "Beispiel: «Offene Offerten diese Woche?»",
    ],
    links: [
      { href: "/heute", label: "Heute" },
      { href: "/kalender", label: "Kalender" },
      { href: "/assistent", label: "Umsatzvorschläge" },
    ],
  };
}

export async function buildRevenueSuggestions(
  garageId: string,
): Promise<RevenueSuggestion[]> {
  const nowLocal = toZonedTime(new Date(), TZ);
  const ctx = await loadDayContext(garageId, nowLocal);
  const freeHours =
    findFreeSlots({
      dayLocal: nowLocal,
      durationMin: 60,
      employees: ctx.employees,
      resources: ctx.resources,
      appointments: ctx.appointments,
    }).length;

  const capacityFit = (needSlots: number): "gut" | "knapp" | "eng" => {
    if (freeHours >= needSlots + 1) return "gut";
    if (freeHours >= needSlots) return "knapp";
    return "eng";
  };

  const suggestions: RevenueSuggestion[] = [];

  // Firmenkunden Reinigung
  const firms = await sql<{
    id: string;
    company_name: string | null;
    city: string | null;
    zip: string | null;
    need_hint: string | null;
  }>(
    `select id, company_name, city, zip, need_hint from customers
     where garage_id = $1 and customer_type = 'firma'
     order by company_name`,
    [garageId],
  );
  for (const f of firms) {
    const fit = capacityFit(1);
    const revenue = 180;
    suggestions.push({
      id: `clean-${f.id}`,
      category: "Reinigung Firmenkunde",
      title: `Innenreinigung · ${f.company_name || "Firma"}`,
      rationale:
        f.need_hint ||
        "Periodische Innenreinigung für Firmenflotte – nachfassen und Termin anbieten.",
      estimatedRevenue: revenue,
      contributionMargin: null, // keine Kostendaten
      capacityFit: fit,
      distanceKm: f.zip === "5507" ? 0 : 6,
      priorityScore: score({
        revenue,
        distanceKm: f.zip === "5507" ? 0 : 6,
        fit,
        margin: null,
      }),
      basis: [
        "Kundentyp Firma",
        f.need_hint ? `Hinweis: ${f.need_hint}` : "Standard-Nachfass Reinigung",
        `Kapazität heute: ${fit} (${freeHours} freie 1h-Fenster)`,
        "Deckungsbeitrag: keine Kostendaten → nicht ausgewiesen",
      ],
      href: `/kunden/${f.id}`,
      external: false,
    });
  }

  // Offene Offerten
  const openOffers = await sql<{
    id: string;
    number: string;
    title: string;
    total: string;
    parts_cost: string | null;
    net_price: string | null;
  }>(
    `select id, number, title, total, parts_cost, net_price from offers
     where garage_id = $1 and status in ('offen','entwurf','gesendet')
     order by total desc nulls last limit 10`,
    [garageId],
  );
  for (const o of openOffers) {
    const revenue = Number(o.total);
    const parts = o.parts_cost != null ? Number(o.parts_cost) : null;
    const margin =
      parts != null && Number.isFinite(parts) && o.net_price != null
        ? Number(o.net_price) - parts
        : null;
    const fit = capacityFit(1);
    suggestions.push({
      id: `offer-${o.id}`,
      category: "Offene Offerte",
      title: `${o.number} · ${o.title}`,
      rationale: "Offerte nachfassen – Abschluss füllt freie Kapazität.",
      estimatedRevenue: revenue,
      contributionMargin: margin,
      capacityFit: fit,
      distanceKm: null,
      priorityScore: score({ revenue, distanceKm: 5, fit, margin }),
      basis: [
        `Offerten-Total ${formatChf(revenue)}`,
        `Kapazität: ${fit}`,
        margin != null
          ? `Deckungsbeitrag ca. ${formatChf(margin)} (Netto − Teile)`
          : "Deckungsbeitrag nicht berechnet (fehlende Kostendaten)",
      ],
      href: `/offerten/${o.id}`,
      external: false,
    });
  }

  // Pneu / Reifenhotel Vorlagen
  const templates = await sql<{
    code: string;
    name: string;
    guideline_price: string | null;
  }>(
    `select code, name, guideline_price from price_templates
     where garage_id = $1 and active = true
       and code in ('radwechsel','reifenmontage','reifenhotel','innenreinigung')
     order by sort_order`,
    [garageId],
  );
  for (const t of templates) {
    const revenue = Number(t.guideline_price ?? 0);
    const fit = capacityFit(t.code === "reifenmontage" ? 2 : 1);
    suggestions.push({
      id: `tpl-${t.code}`,
      category: t.code.includes("reifen") || t.code === "radwechsel" ? "Pneu / Reifen" : "Reinigung",
      title: `${t.name} anbieten`,
      rationale: `Saisonale/standard Leistung «${t.name}» mit Richtpreis – Kunden aktiv ansprechen.`,
      estimatedRevenue: revenue || null,
      contributionMargin: null,
      capacityFit: fit,
      distanceKm: 0,
      priorityScore: score({ revenue: revenue || 80, distanceKm: 0, fit, margin: null }),
      basis: [
        `Vorlage ${t.code}`,
        revenue ? `Richtpreis ${formatChf(revenue)}` : "Kein Richtpreis",
        `Kapazität: ${fit}`,
        "Deckungsbeitrag nur mit Kostendaten",
      ],
      href: `/offerten/neu?template=${t.code}`,
      external: false,
    });
  }

  // Externe Quellen Ofri/Renovero
  const sources = await sql<{
    id: string;
    code: string;
    name: string;
    url: string | null;
    region: string | null;
    typical_revenue: string | null;
    distance_km: string | null;
    source_type: string;
    notes: string | null;
  }>(
    `select * from revenue_sources where garage_id = $1 and active = true order by distance_km nulls last`,
    [garageId],
  );
  for (const s of sources) {
    const revenue = Number(s.typical_revenue ?? 0);
    const distance = s.distance_km != null ? Number(s.distance_km) : null;
    const fit = capacityFit(2);
    suggestions.push({
      id: `ext-${s.id}`,
      category: "Regional extern",
      title: s.name,
      rationale:
        s.notes ||
        "Externe Plattform – Auftrag manuell prüfen und bei Passung annehmen.",
      estimatedRevenue: revenue || null,
      contributionMargin: null,
      capacityFit: fit,
      distanceKm: distance,
      priorityScore: score({
        revenue: revenue || 200,
        distanceKm: distance ?? 20,
        fit,
        margin: null,
      }),
      basis: [
        s.source_type === "manual_link"
          ? "Manueller Direktlink (keine Live-Schnittstelle)"
          : "Freigegebene Schnittstelle",
        s.region ? `Region ${s.region}` : "Region unbekannt",
        distance != null ? `Entfernung ca. ${distance} km` : "Entfernung unbekannt",
        `Kapazität: ${fit}`,
        "Deckungsbeitrag: keine Kostendaten",
      ],
      href: s.url || "/assistent",
      external: true,
    });
  }

  return suggestions.sort((a, b) => b.priorityScore - a.priorityScore);
}

function score(opts: {
  revenue: number;
  distanceKm: number;
  fit: "gut" | "knapp" | "eng";
  margin: number | null;
}): number {
  const fitScore = opts.fit === "gut" ? 30 : opts.fit === "knapp" ? 15 : 0;
  const distScore = Math.max(0, 25 - opts.distanceKm);
  const revScore = Math.min(40, opts.revenue / 50);
  const marginScore =
    opts.margin != null ? Math.min(20, Math.max(0, opts.margin) / 40) : 0;
  return Math.round((fitScore + distScore + revScore + marginScore) * 10) / 10;
}

export async function prepareDeterministicDrafts(garageId: string, userName: string) {
  const created: string[] = [];

  // Umbuchungs-Vorschlag wenn Abholung gefährdet
  const nowLocal = toZonedTime(new Date(), TZ);
  const ctx = await loadDayContext(garageId, nowLocal);
  const atRisk = ctx.appointments.filter((a) => isPickupAtRisk(a));
  for (const a of atRisk.slice(0, 2)) {
    const existing = await sql(
      `select id from assistant_drafts
       where garage_id = $1 and draft_type = 'reschedule'
         and status = 'vorgeschlagen'
         and title like $2`,
      [garageId, `%${a.title}%`],
    );
    if (existing.length) continue;
    const slots = findFreeSlots({
      dayLocal: nowLocal,
      durationMin: 30,
      employees: ctx.employees,
      resources: ctx.resources,
      appointments: ctx.appointments,
    });
    const payload = {
      appointment_id: a.id,
      current_start: a.starts_at,
      proposed_start: slots[0]?.start.toISOString() ?? null,
      proposed_employee: slots[0]?.employeeName ?? null,
      note: "Nur Vorschlag – Umbuchung erst nach Freigabe.",
    };
    await sql(
      `insert into assistant_drafts (
        garage_id, draft_type, title, summary, payload_json, rationale, status, created_by,
        related_work_order_id
      ) values ($1,'reschedule',$2,$3,$4,$5,'vorgeschlagen',$6,$7)`,
      [
        garageId,
        `Umbuchung: ${a.title}`,
        "Abholung gefährdet – alternativer Slot vorgeschlagen.",
        JSON.stringify(payload),
        "Auftrag nicht abholbereit und Abholung ≤ 4 h. Mitarbeitende müssen freigeben.",
        userName,
        a.work_order_id ?? null,
      ],
    );
    created.push(a.title);
  }

  // Rechnungsentwurf-Hinweis für abgeholt ohne Rechnung
  const unpaid = await sql<{ id: string; number: string; title: string }>(
    `select id, number, title from work_orders
     where garage_id = $1 and status = 'abgeholt'
       and invoice_status in ('keine','offen')
     order by completed_at desc nulls last limit 3`,
    [garageId],
  );
  for (const w of unpaid) {
    const existing = await sql(
      `select id from assistant_drafts
       where garage_id = $1 and draft_type = 'invoice' and status = 'vorgeschlagen'
         and related_work_order_id = $2`,
      [garageId, w.id],
    );
    if (existing.length) continue;
    await sql(
      `insert into assistant_drafts (
        garage_id, draft_type, title, summary, payload_json, rationale, status, created_by,
        related_work_order_id
      ) values ($1,'invoice',$2,$3,$4,$5,'vorgeschlagen',$6,$7)`,
      [
        garageId,
        `Rechnungsentwurf ${w.number}`,
        `Auftrag ${w.number} abgeholt ohne Rechnung – Entwurf vorbereiten.`,
        JSON.stringify({
          work_order_id: w.id,
          action: "create_invoice_draft",
          note: "Nach Freigabe: Rechnung als Entwurf aus Auftrag erzeugen.",
        }),
        "Status abgeholt und invoice_status offen/keine.",
        userName,
        w.id,
      ],
    );
    created.push(w.number);
  }

  return created;
}

export { customerDisplayName };
