import { addMinutes, areIntervalsOverlapping, parseISO } from "date-fns";

export type AppointmentRow = {
  id: string;
  kind: string;
  title: string;
  starts_at: string | Date;
  ends_at: string | Date;
  buffer_before_min: number;
  buffer_after_min: number;
  employee_id: string | null;
  resource_id: string | null;
  employee_name?: string | null;
  resource_name?: string | null;
  work_order_id?: string | null;
  work_status?: string | null;
  plate?: string | null;
};

function asDate(value: string | Date): Date {
  if (value instanceof Date) return value;
  return parseISO(value);
}

export function effectiveInterval(a: AppointmentRow) {
  const start = addMinutes(asDate(a.starts_at), -(a.buffer_before_min || 0));
  const end = addMinutes(asDate(a.ends_at), a.buffer_after_min || 0);
  return { start, end };
}

export function findConflicts(appointments: AppointmentRow[]) {
  const conflicts = new Set<string>();
  for (let i = 0; i < appointments.length; i++) {
    for (let j = i + 1; j < appointments.length; j++) {
      const a = appointments[i];
      const b = appointments[j];
      const sameResource =
        a.resource_id && b.resource_id && a.resource_id === b.resource_id;
      const sameEmployee =
        a.employee_id && b.employee_id && a.employee_id === b.employee_id;
      if (!sameResource && !sameEmployee) continue;
      const ia = effectiveInterval(a);
      const ib = effectiveInterval(b);
      if (
        areIntervalsOverlapping(
          { start: ia.start, end: ia.end },
          { start: ib.start, end: ib.end },
          { inclusive: false },
        )
      ) {
        conflicts.add(a.id);
        conflicts.add(b.id);
      }
    }
  }
  return conflicts;
}

/** Abholung gefährdet, wenn zugehörige Arbeit noch nicht abholbereit/abgeholt und Abholung bald. */
export function isPickupAtRisk(
  appointment: AppointmentRow,
  now = new Date(),
): boolean {
  if (appointment.kind !== "abholung") return false;
  const status = appointment.work_status;
  if (!status) return false;
  if (status === "abholbereit" || status === "abgeholt") return false;
  const pickup = asDate(appointment.starts_at);
  const hours = (pickup.getTime() - now.getTime()) / (1000 * 60 * 60);
  return hours <= 4;
}
