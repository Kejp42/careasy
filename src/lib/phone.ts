/** Normalisierung CH-Telefon für Dubletten-Vergleich */
export function normalizePhone(raw: string | null | undefined): string {
  if (!raw) return "";
  let s = raw.replace(/[^\d+]/g, "");
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  if (s.startsWith("0") && !s.startsWith("+")) s = `+41${s.slice(1)}`;
  return s;
}

export function normalizeEmail(raw: string | null | undefined): string {
  return (raw || "").trim().toLowerCase();
}

export function phonesMatch(a: string | null | undefined, b: string | null | undefined) {
  const na = normalizePhone(a);
  const nb = normalizePhone(b);
  return !!na && !!nb && na === nb;
}
