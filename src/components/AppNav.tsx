"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavItem = { href: string; label: string; badge?: number };
type NavGroup = { label?: string; items: NavItem[] };

export function AppNav({
  groups,
  bottom,
}: {
  groups: NavGroup[];
  bottom: NavItem[];
}) {
  const pathname = usePathname();
  const active = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav className="flex flex-col gap-5 px-3 py-4">
      {groups.map((group, gi) => (
        <div key={gi}>
          {group.label ? (
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
              {group.label}
            </p>
          ) : null}
          <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={`${item.href}:${item.label}`}>
                <Link
                  href={item.href}
                  className={`nav-link ${active(item.href.split("?")[0]) ? "nav-link-active" : ""}`}
                >
                  <span className="flex-1">{item.label}</span>
                  {item.badge && item.badge > 0 ? (
                    <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--ink)] px-1.5 text-[10px] font-semibold text-white">
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="border-t border-[var(--line)] pt-4">
        <ul className="space-y-0.5">
          {bottom.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className={`nav-link ${active(item.href) ? "nav-link-active" : ""}`}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
