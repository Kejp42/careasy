/** Swiss QR reference (27 digits) with mod-10 recursive check digit. */
export function buildQrReference(baseDigits: string): string {
  const digits = baseDigits.replace(/\D/g, "").padStart(26, "0").slice(-26);
  const check = mod10(digits);
  return digits + String(check);
}

function mod10(number: string): number {
  const table = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5];
  let carry = 0;
  for (const ch of number) {
    carry = table[(carry + Number(ch)) % 10];
  }
  return (10 - carry) % 10;
}

export function formatQrReference(ref: string): string {
  const d = ref.replace(/\D/g, "");
  return d.replace(/(\d{2})(\d{5})(\d{5})(\d{5})(\d{5})(\d{5})/, "$1 $2 $3 $4 $5 $6");
}
