import Link from "next/link";
import { logoutAction } from "@/lib/actions/auth";
import type { SessionUser } from "@/lib/types";

export function AppShell({
  session,
  modules,
  children,
}: {
  session: SessionUser;
  modules?: { inventory?: boolean; crm?: boolean };
  children: React.ReactNode;
}) {
  const nav = [
    { href: "/heute", label: "Heute" },
    { href: "/kalender", label: "Kalender" },
    { href: "/anmeldungen", label: "Anmeldungen" },
    { href: "/kunden", label: "Kunden" },
    { href: "/crm", label: "CRM" },
    { href: "/fahrzeuge", label: "Fahrzeuge" },
    { href: "/ausweis", label: "Ausweis" },
    ...(modules?.inventory ? [{ href: "/bestand", label: "Bestand" }] : []),
    { href: "/ankauf", label: "Ankauf" },
    { href: "/offerten", label: "Offerten" },
    { href: "/offerten/vorlagen", label: "Vorlagen" },
    { href: "/auftraege", label: "Aufträge" },
    { href: "/rechnungen", label: "Rechnungen" },
    { href: "/assistent", label: "Assistent" },
    { href: "/einstellungen", label: "Einstellungen" },
  ];

  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--line)] bg-[var(--panel)]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
              Werkstattsteuerung
            </p>
            <h1 className="font-display text-lg font-semibold text-[var(--ink)]">
              {session.garageName}
            </h1>
          </div>
          <div className="flex items-center gap-3 text-sm text-[var(--muted)]">
            <span>{session.fullName}</span>
            <form action={logoutAction}>
              <button className="btn-secondary px-3 py-1.5 text-sm" type="submit">
                Abmelden
              </button>
            </form>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-2 pb-2">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className="nav-link">
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
