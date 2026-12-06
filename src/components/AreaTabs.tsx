import Link from "next/link";

export function AreaTabs({
  items,
  activeHref,
}: {
  items: { href: string; label: string }[];
  activeHref: string;
}) {
  return (
    <div className="mb-5 flex flex-wrap gap-1 border-b border-[var(--line)] pb-2">
      {items.map((item) => {
        const base = item.href.split("?")[0];
        const active =
          activeHref === base ||
          (base !== "/crm" &&
            base !== "/bestand" &&
            base !== "/werkstatt" &&
            base !== "/buero" &&
            base !== "/kunden" &&
            activeHref.startsWith(`${base}/`));
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`rounded-md px-3 py-1.5 text-sm ${
              active
                ? "bg-[var(--soft)] font-semibold text-[var(--ink)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}

export const WERKSTATT_TABS = [
  { href: "/werkstatt", label: "Arbeitsliste" },
  { href: "/kalender", label: "Kalender" },
  { href: "/auftraege", label: "Aufträge" },
  { href: "/anmeldungen", label: "Annahme / QR" },
];

export const FAHRZEUGE_TABS = [
  { href: "/bestand", label: "Bestand" },
  { href: "/ankauf", label: "Ankauf" },
  { href: "/ausweis", label: "Ausweis erfassen" },
];

export const KUNDEN_TABS = [
  { href: "/kunden", label: "Akten" },
  { href: "/fahrzeuge", label: "Kundenfahrzeuge" },
];

export const AKQUISE_TABS = [
  { href: "/crm", label: "Firmen" },
  { href: "/crm/import", label: "Import" },
  { href: "/crm/posteingang", label: "Antworten" },
];

export const BUERO_TABS = [
  { href: "/buero", label: "Übersicht" },
  { href: "/offerten", label: "Offerten" },
  { href: "/offerten/vorlagen", label: "Vorlagen" },
  { href: "/rechnungen", label: "Rechnungen" },
];

export function buildReturnQuery(
  params: Record<string, string | undefined>,
): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v != null && v !== "") q.set(k, v);
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}
