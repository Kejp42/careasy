import Link from "next/link";
import { logoutAction } from "@/lib/actions/auth";
import type { SessionUser } from "@/lib/types";
import { AppNav } from "./AppNav";

export function AppShell({
  session,
  modules,
  akquiseBadge = 0,
  children,
}: {
  session: SessionUser;
  modules?: { inventory?: boolean; crm?: boolean };
  akquiseBadge?: number;
  children: React.ReactNode;
}) {
  const groups = [
    {
      items: [{ href: "/heute", label: "Heute" }],
    },
    {
      label: "Ankauf & Bestand",
      items: [
        { href: "/ankauf", label: "Ankauf" },
        ...(modules?.inventory
          ? [
              { href: "/bestand", label: "Bestand" },
              { href: "/bestand?view=verkauf", label: "Verkauf" },
            ]
          : []),
        { href: "/ausweis", label: "Ausweis-Scan" },
      ],
    },
    {
      label: "Werkstatt",
      items: [
        { href: "/kalender", label: "Kalender" },
        { href: "/anmeldungen", label: "Annahme / QR" },
        { href: "/auftraege", label: "Aufträge" },
      ],
    },
    {
      label: "Kunden",
      items: [
        { href: "/kunden", label: "Akten" },
        { href: "/fahrzeuge", label: "Fahrzeuge" },
        { href: "/anmeldungen", label: "QR-Anmeldungen" },
      ],
    },
    {
      label: "Akquise",
      items: [
        { href: "/crm", label: "Firmen", badge: akquiseBadge },
        { href: "/crm/import", label: "Excel-Import" },
        { href: "/crm/posteingang", label: "Antworten" },
      ],
    },
    {
      label: "Buchhaltung",
      items: [
        { href: "/offerten", label: "Offerten" },
        { href: "/offerten/vorlagen", label: "Vorlagen" },
        { href: "/rechnungen", label: "Rechnungen" },
      ],
    },
  ];

  const bottom = [
    { href: "/assistent", label: "KI-Assistent" },
    { href: "/einstellungen", label: "Einstellungen" },
  ];

  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[var(--line)] bg-white lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="flex items-center gap-3 border-b border-[var(--line)] px-4 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--ink)] text-xs font-bold text-white">
            BG
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[var(--ink)]">
              Bahnhof Garage
            </p>
            <p className="truncate text-xs text-[var(--muted)]">Mellingen</p>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <AppNav groups={groups} bottom={bottom} />
        </div>
        <div className="shrink-0 border-t border-[var(--line)] px-4 py-3">
          <p className="truncate text-sm font-medium text-[var(--ink)]">
            {session.fullName}
          </p>
          <p className="truncate text-xs text-[var(--muted)]">
            {session.garageName} · {session.role}
          </p>
          <form action={logoutAction} className="mt-2">
            <button className="btn-link text-xs" type="submit">
              Abmelden
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 flex-1 overflow-x-hidden">
        <header className="sticky top-0 z-10 border-b border-[var(--line)] bg-white/95 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ink)] text-[10px] font-bold text-white lg:hidden">
                BG
              </div>
              <p className="truncate text-xs text-[var(--muted)]">
                Garage <span className="text-[var(--ink)]">›</span>{" "}
                <Link href="/heute" className="text-[var(--ink)]">
                  Übersicht
                </Link>
              </p>
            </div>
            <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
              <form action="/kunden" method="get" className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
                <input
                  className="field w-full py-2 pl-3 pr-3 text-sm"
                  name="q"
                  type="search"
                  placeholder="Kunden, Fahrzeuge suchen"
                />
              </form>
              <Link href="/kalender" className="btn-primary whitespace-nowrap">
                + Neuer Termin
              </Link>
            </div>
          </div>
          <div className="border-t border-[var(--line)] px-2 py-2 lg:hidden">
            <div className="flex gap-1 overflow-x-auto pb-1">
              {[
                { href: "/heute", label: "Heute" },
                { href: "/ankauf", label: "Ankauf" },
                { href: "/kalender", label: "Werkstatt" },
                { href: "/kunden", label: "Kunden" },
                { href: "/crm", label: "Akquise", badge: akquiseBadge },
                { href: "/rechnungen", label: "Buchhaltung" },
                { href: "/assistent", label: "KI" },
                { href: "/einstellungen", label: "Einstellungen" },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="nav-link shrink-0"
                >
                  {item.label}
                  {item.badge && item.badge > 0 ? (
                    <span className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--ink)] px-1.5 text-[10px] font-semibold text-white">
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              ))}
            </div>
          </div>
        </header>
        <main className="px-4 py-6 lg:px-6">{children}</main>
      </div>
    </div>
  );
}
