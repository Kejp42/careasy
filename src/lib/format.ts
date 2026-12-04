import { formatInTimeZone } from "date-fns-tz";
import { de } from "date-fns/locale";

export const TZ = "Europe/Zurich";

export function formatChf(amount: number | string | null | undefined): string {
  const n = Number(amount ?? 0);
  return new Intl.NumberFormat("de-CH", {
    style: "currency",
    currency: "CHF",
  }).format(n);
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "–";
  return formatInTimeZone(value, TZ, "dd.MM.yyyy HH:mm", { locale: de });
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "–";
  return formatInTimeZone(value, TZ, "dd.MM.yyyy", { locale: de });
}

export function formatTime(value: string | Date | null | undefined): string {
  if (!value) return "–";
  return formatInTimeZone(value, TZ, "HH:mm", { locale: de });
}

export function customerDisplayName(c: {
  customer_type?: string;
  company_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
}): string {
  if (c.customer_type === "firma" && c.company_name) return c.company_name;
  return [c.first_name, c.last_name].filter(Boolean).join(" ") || "Ohne Name";
}
