"use client";

import { useT } from "@/components/i18n/I18nProvider";
import Link from "@/components/i18n/Link";
import type { NavSection } from "@/components/layout/Navbar";
import type { Dictionary } from "@/lib/i18n";

type Tab = NavSection | "perfil";

const tabs: { id: Tab; label: (t: Dictionary) => string; href: string; icon: React.ReactNode }[] = [
  {
    id: "explorar",
    label: (t) => t.tabs.explore,
    href: "/",
    icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="10" />
        <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
      </svg>
    ),
  },
  {
    id: "boletos",
    label: (t) => t.tabs.myTickets,
    href: "/mis-boletos",
    icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
        <path d="M4 4h16c1.1 0 2 .9 2 2v3c-1.1 0-2 .9-2 2s.9 2 2 2v3c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2v-3c1.1 0 2-.9 2-2s-.9-2-2-2V6c0-1.1.9-2 2-2z" />
      </svg>
    ),
  },
  {
    id: "contacto",
    label: (t) => t.tabs.contact,
    href: "/contacto",
    icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <polyline points="22 6 12 13 2 6" />
      </svg>
    ),
  },
  {
    id: "perfil",
    label: (t) => t.tabs.profile,
    href: "/perfil",
    icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    ),
  },
];

/** Barra de pestañas inferior, solo en teléfono. */
export default function MobileTabBar({ active, badge }: { active: Tab; badge?: number }) {
  const t = useT();
  return (
    <nav
      aria-label={t.tabs.label}
      className="fixed inset-x-0 bottom-0 z-150 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <ul className="grid grid-cols-4">
        {tabs.map((tab) => {
          const isActive = tab.id === active;
          return (
            <li key={tab.id}>
              <Link
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold ${isActive ? "text-brand" : "text-muted"}`}
              >
                <span className="relative" aria-hidden="true">
                  {tab.icon}
                  {isActive && !!badge && (
                    <span className="absolute -right-2 -top-1.5 flex size-3.5 items-center justify-center rounded-full bg-brand text-[8px] font-bold text-white ring-2 ring-white">
                      {badge}
                    </span>
                  )}
                </span>
                {tab.label(t)}
                {isActive && !!badge && <span className="sr-only"> ({t.nav.activeTickets(badge)})</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
