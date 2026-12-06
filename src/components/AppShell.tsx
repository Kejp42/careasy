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
  const mainItems = [
    { href: "/heute", label: "Heute" },
    ...(modules?.crm !== false
      ? [{ href: "/crm", label: "Akquise", badge: akquiseBadge }]
      : []),
    { href: "/werkstatt", label: "Werkstatt" },
    ...(modules?.inventory
      ? [{ href: "/bestand", label: "Fahrzeuge" }]
      : [{ href: "/ankauf", label: "Fahrzeuge" }]),
    { href: "/kunden", label: "Kunden" },
    { href: "/buero", label: "Büro" },
  ];

  const bottom = [{ href: "/einstellungen", label: "Einstellungen" }];

  const mobileItems = [
    ...mainItems,
    { href: "/assistent", label: "KI" },
    ...bottom,
  ];

  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-56 shrink-0 flex-col border-r border-[var(--line)] bg-white lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="flex items-center gap-3 border-b border-[var(--line)] px-4 py-4">
          <div className="flex h-8 w-8 items-center justify-center bg-[var(--ink)] text-[10px] font-bold text-white">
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
          <AppNav groups={[{ items: mainItems }]} bottom={bottom} />
        </div>
        <div className="shrink-0 border-t border-[var(--line)] px-4 py-3">
          <p className="truncate text-sm font-medium text-[var(--ink)]">
            {session.fullName}
          </p>
          <p className="truncate text-xs text-[var(--muted)]">
            {session.garageName} · {session.role}
          </p>
          <p className="mt-2">
            <Link href="/assistent" className="btn-link text-xs">
              KI-Assistent
            </Link>
          </p>
          <form action={logoutAction} className="mt-2">
            <button className="btn-link text-xs" type="submit">
              Abmelden
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 flex-1 overflow-x-hidden">
        <header className="sticky top-0 z-10 border-b border-[var(--line)] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center bg-[var(--ink)] text-[10px] font-bold text-white lg:hidden">
                BG
              </div>
              <p className="truncate text-xs text-[var(--muted)] lg:hidden">
                Bahnhof Garage
              </p>
            </div>
            <form
              action="/kunden"
              method="get"
              className="relative min-w-0 flex-1 sm:max-w-xs sm:flex-none"
            >
              <input
                className="field w-full py-2 text-sm"
                name="q"
                type="search"
                placeholder="Kunden, Fahrzeuge suchen"
              />
            </form>
          </div>
          <div className="border-t border-[var(--line)] px-2 py-2 lg:hidden">
            <div className="flex gap-1 overflow-x-auto pb-1">
              {mobileItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="nav-link shrink-0"
                >
                  {item.label}
                  {"badge" in item && item.badge && item.badge > 0 ? (
                    <span className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--ink)] px-1.5 text-[10px] font-semibold text-white">
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              ))}
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-6 lg:px-6">{children}</main>
      </div>
    </div>
  );
}
