import Link from "next/link";
import {
  addDays,
  eachDayOfInterval,
  eachHourOfInterval,
  format,
  parseISO,
  startOfDay,
  startOfWeek,
} from "date-fns";
import { fromZonedTime, toZonedTime } from "date-fns-tz";
import { AreaTabs, WERKSTATT_TABS } from "@/components/AreaTabs";
import {
  CalendarGrid,
  appointmentsInSlot,
  formatDayLabel,
} from "@/components/CalendarGrid";
import { PageHeader, StatusBadge } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import {
  findConflicts,
  isPickupAtRisk,
  type AppointmentRow,
} from "@/lib/calendar";
import { sql } from "@/lib/db";
import { formatTime, TZ } from "@/lib/format";

export default async function KalenderPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; date?: string }>;
}) {
  const session = await requireSession();
  const params = await searchParams;
  const view = params.view === "woche" ? "woche" : "tag";
  const base = params.date
    ? toZonedTime(parseISO(params.date), TZ)
    : toZonedTime(new Date(), TZ);
  const dayStartLocal = startOfDay(base);
  const rangeStartLocal =
    view === "woche"
      ? startOfWeek(dayStartLocal, { weekStartsOn: 1 })
      : dayStartLocal;
  const days =
    view === "woche"
      ? eachDayOfInterval({
          start: rangeStartLocal,
          end: addDays(rangeStartLocal, 4),
        })
      : [rangeStartLocal];

  const rangeStart = fromZonedTime(rangeStartLocal, TZ);
  const rangeEnd = fromZonedTime(addDays(days[days.length - 1], 1), TZ);

  const appointments = await sql<
    AppointmentRow & {
      employee_name: string | null;
      resource_name: string | null;
      plate: string | null;
      work_status: string | null;
    }
  >(
    `select a.*, e.full_name as employee_name, r.name as resource_name,
            coalesce(v.plate, iv.plate, iv.make || ' ' || iv.model) as plate,
            w.status as work_status
     from appointments a
     left join employees e on e.id = a.employee_id
     left join resources r on r.id = a.resource_id
     left join vehicles v on v.id = a.vehicle_id
     left join inventory_vehicles iv on iv.id = a.inventory_vehicle_id
     left join work_orders w on w.id = a.work_order_id
     where a.garage_id = $1
       and a.starts_at < $3
       and a.ends_at > $2
     order by a.starts_at`,
    [session.garageId, rangeStart.toISOString(), rangeEnd.toISOString()],
  );

  const employees = await sql<{
    id: string;
    full_name: string;
    qualifications: string[];
  }>(
    `select id, full_name, qualifications from employees
     where garage_id = $1 and active = true order by full_name`,
    [session.garageId],
  );
  const resources = await sql<{ id: string; name: string; resource_type: string }>(
    `select id, name, resource_type from resources
     where garage_id = $1 and active = true order by name`,
    [session.garageId],
  );
  const absences = await sql<{
    employee_id: string;
    starts_at: string;
    ends_at: string;
    reason: string | null;
    full_name: string;
  }>(
    `select a.employee_id, a.starts_at, a.ends_at, a.reason, e.full_name
     from absences a join employees e on e.id = a.employee_id
     where a.garage_id = $1 and a.starts_at < $3 and a.ends_at > $2`,
    [session.garageId, rangeStart.toISOString(), rangeEnd.toISOString()],
  );

  const conflicts = findConflicts(appointments);
  const atRisk = new Set(
    appointments.filter((a) => isPickupAtRisk(a)).map((a) => a.id),
  );
  const hours = eachHourOfInterval({
    start: new Date(2000, 0, 1, 7),
    end: new Date(2000, 0, 1, 17),
  });

  const daySlots = days.map((d) => ({
    dayKey: d.toISOString(),
    dayLabel: formatDayLabel(d),
    hours: hours.map((h) => {
      const slotStart = fromZonedTime(
        new Date(d.getFullYear(), d.getMonth(), d.getDate(), h.getHours()),
        TZ,
      );
      const slotEnd = fromZonedTime(
        new Date(d.getFullYear(), d.getMonth(), d.getDate(), h.getHours() + 1),
        TZ,
      );
      return {
        hourLabel: format(h, "HH:mm"),
        appointments: appointmentsInSlot(appointments, slotStart, slotEnd),
      };
    }),
  }));

  const prev =
    view === "woche"
      ? format(addDays(rangeStartLocal, -7), "yyyy-MM-dd")
      : format(addDays(dayStartLocal, -1), "yyyy-MM-dd");
  const next =
    view === "woche"
      ? format(addDays(rangeStartLocal, 7), "yyyy-MM-dd")
      : format(addDays(dayStartLocal, 1), "yyyy-MM-dd");
  const today = format(toZonedTime(new Date(), TZ), "yyyy-MM-dd");

  return (
    <div>
      <PageHeader
        title="Kalender"
        subtitle="Tag/Woche mit Ressourcen, Mitarbeitenden und Puffer · Doppelbuchungen und gefährdete Abholungen markiert"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link className="btn-secondary" href={`/kalender?view=${view}&date=${prev}`}>
              Zurück
            </Link>
            <Link className="btn-secondary" href={`/kalender?view=${view}&date=${today}`}>
              Heute
            </Link>
            <Link className="btn-secondary" href={`/kalender?view=${view}&date=${next}`}>
              Weiter
            </Link>
            <Link
              className={view === "tag" ? "btn-primary" : "btn-secondary"}
              href={`/kalender?view=tag&date=${format(dayStartLocal, "yyyy-MM-dd")}`}
            >
              Tag
            </Link>
            <Link
              className={view === "woche" ? "btn-primary" : "btn-secondary"}
              href={`/kalender?view=woche&date=${format(dayStartLocal, "yyyy-MM-dd")}`}
            >
              Woche
            </Link>
          </div>
        }
      />
      <AreaTabs items={WERKSTATT_TABS} activeHref="/kalender" />

      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <StatusBadge tone="danger">Doppelbuchung</StatusBadge>
        <StatusBadge tone="warn">Abholung gefährdet</StatusBadge>
        <StatusBadge tone="info">Annahme</StatusBadge>
        <StatusBadge>Arbeit</StatusBadge>
        <StatusBadge tone="ok">Abholung</StatusBadge>
        <StatusBadge tone="info">Probefahrt</StatusBadge>
        <StatusBadge>Aufbereitung (intern)</StatusBadge>
      </div>

      <CalendarGrid days={daySlots} conflicts={conflicts} atRisk={atRisk} />

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <section className="panel">
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Mitarbeitende
          </h3>
          <ul className="space-y-2 text-sm">
            {employees.map((e) => (
              <li key={e.id}>
                <div className="font-medium">{e.full_name}</div>
                <div className="text-[var(--muted)]">
                  {(e.qualifications || []).join(", ") || "keine Qualifikation"}
                </div>
              </li>
            ))}
          </ul>
          {absences.length > 0 ? (
            <div className="mt-4">
              <h4 className="text-xs font-semibold uppercase text-[var(--muted)]">
                Abwesenheiten / Pausen
              </h4>
              <ul className="mt-2 space-y-1 text-sm">
                {absences.map((a, i) => (
                  <li key={i}>
                    {a.full_name}: {formatTime(a.starts_at)}–{formatTime(a.ends_at)}
                    {a.reason ? ` (${a.reason})` : ""}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
        <section className="panel">
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Ressourcen
          </h3>
          <ul className="space-y-2 text-sm">
            {resources.map((r) => (
              <li key={r.id}>
                <span className="font-medium">{r.name}</span>
                <span className="text-[var(--muted)]"> · {r.resource_type}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
