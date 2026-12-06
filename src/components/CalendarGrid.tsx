import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import { formatTime } from "@/lib/format";
import { APPOINTMENT_KIND_LABELS } from "@/lib/types";
import type { AppointmentRow } from "@/lib/calendar";

type DaySlot = {
  dayKey: string;
  dayLabel: string;
  hours: Array<{
    hourLabel: string;
    appointments: AppointmentRow[];
  }>;
};

export function CalendarGrid({
  days,
  conflicts,
  atRisk,
}: {
  days: DaySlot[];
  conflicts: Set<string>;
  atRisk: Set<string>;
}) {
  const hourCount = days[0]?.hours.length ?? 0;
  return (
    <div
      className="cal-grid overflow-x-auto"
      style={{ ["--cols" as string]: String(days.length) }}
    >
      <div className="cal-cell bg-[var(--soft)] text-xs font-medium text-[var(--muted)]">
        Zeit
      </div>
      {days.map((d) => (
        <div key={d.dayKey} className="cal-cell bg-[var(--soft)] text-sm font-semibold">
          {d.dayLabel}
        </div>
      ))}
      {Array.from({ length: hourCount }).map((_, hourIdx) => (
        <HourRow
          key={`hour-${hourIdx}`}
          hourLabel={days[0].hours[hourIdx].hourLabel}
          cells={days.map((d) => ({
            key: `${d.dayKey}-${hourIdx}`,
            appointments: d.hours[hourIdx].appointments,
          }))}
          conflicts={conflicts}
          atRisk={atRisk}
        />
      ))}
    </div>
  );
}

function HourRow({
  hourLabel,
  cells,
  conflicts,
  atRisk,
}: {
  hourLabel: string;
  cells: Array<{ key: string; appointments: AppointmentRow[] }>;
  conflicts: Set<string>;
  atRisk: Set<string>;
}) {
  return (
    <>
      <div className="cal-cell text-xs text-[var(--muted)]">{hourLabel}</div>
      {cells.map((cell) => (
        <div key={cell.key} className="cal-cell">
          {cell.appointments.map((a) => {
            const conflict = conflicts.has(a.id);
            const risk = atRisk.has(a.id);
            return (
              <div
                key={a.id}
                className={`appt appt-${a.kind} ${conflict ? "appt-conflict" : ""} ${risk ? "appt-risk" : ""}`}
              >
                <div className="font-semibold">
                  {formatTime(a.starts_at)}–{formatTime(a.ends_at)} ·{" "}
                  {APPOINTMENT_KIND_LABELS[a.kind] ?? a.kind}
                </div>
                <div>{a.title}</div>
                <div className="opacity-80">
                  {[a.plate, a.employee_name, a.resource_name]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
                {(a.buffer_before_min > 0 || a.buffer_after_min > 0) && (
                  <div className="opacity-70">
                    Puffer {a.buffer_before_min}/{a.buffer_after_min} Min.
                  </div>
                )}
                {conflict ? <div>⚠ Doppelbuchung</div> : null}
                {risk ? <div>⚠ Abholung gefährdet</div> : null}
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}

export function formatDayLabel(d: Date) {
  return format(d, "EEE dd.MM.", { locale: de });
}

export function appointmentsInSlot(
  appointments: AppointmentRow[],
  slotStart: Date,
  slotEnd: Date,
) {
  return appointments.filter((a) => {
    const s =
      a.starts_at instanceof Date ? a.starts_at : parseISO(String(a.starts_at));
    return s >= slotStart && s < slotEnd;
  });
}
