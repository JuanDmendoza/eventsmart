"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { logout } from "@/app/[lang]/(auth)/actions";
import type { EventStatus } from "@/lib/types";
import { selectEvent } from "../actions";

export type NavUser = { name: string; initials: string };
export type NavEvent = { slug: string; name: string; status: EventStatus };

/* =========================================================
   Sidebar + barra superior del panel admin.
   ========================================================= */

const items = [
  {
    href: "/admin",
    title: "Dashboard",
    subtitle: "Vista general de aforo",
    icon: <path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z" />,
  },
  {
    href: "/admin/eventos",
    title: "Gestión de Eventos",
    subtitle: "Festivales, fechas y aforo",
    icon: (
      <>
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </>
    ),
  },
  {
    href: "/admin/asistentes",
    title: "Asistentes y Reservas",
    subtitle: "Control de tickets y padrón",
    icon: (
      <>
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </>
    ),
  },
  {
    href: "/admin/accesos",
    title: "Accesos en Vivo",
    subtitle: "Torniquetes y validaciones",
    live: true,
    icon: <path d="M4 4h16v16H4zM12 4v16" />,
  },
  {
    href: "/admin/usuarios",
    title: "Gestión de Usuarios",
    subtitle: "Cuentas, roles y accesos",
    icon: (
      <>
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
  },
  {
    href: "/admin/mensajes",
    title: "Mensajes",
    subtitle: "Formulario de contacto",
    icon: (
      <>
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="m22 6-10 7L2 6" />
      </>
    ),
  },
  {
    href: "/admin/reportes",
    title: "Reportes",
    subtitle: "Exportación y balances",
    icon: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6M16 13H8M16 17H8" />
      </>
    ),
  },
];

const isActive = (pathname: string | null, href: string) =>
  pathname !== null && (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      {children}
    </svg>
  );
}

function LivePill() {
  return (
    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-px text-[9px] font-extrabold tracking-[0.06em] text-emerald-600">
      LIVE
    </span>
  );
}

export function AdminSidebar({ user }: { user?: NavUser }) {
  return <SidebarView pathname={usePathname()} user={user} />;
}

/** Versión sin hooks para el fallback del layout (la ruta aún no se conoce al prerenderizar). */
export function AdminSidebarFallback() {
  return <SidebarView pathname={null} />;
}

function SidebarView({ pathname, user }: { pathname: string | null; user?: NavUser }) {
  return (
    <aside className="sticky top-0 flex h-screen w-[230px] shrink-0 flex-col border-r border-slate-200 bg-white max-lg:hidden">
      <div className="border-b border-dashed border-slate-200 px-5 pb-4 pt-6">
        <Link href="/" className="flex select-none items-center gap-0.5" title="Volver al catálogo">
          <span className="inline-block -translate-y-0.5 font-script text-[46px] leading-[0.65] text-ink">E</span>
          <span className="flex flex-col font-display text-[14.5px] uppercase leading-[0.82] tracking-[0.04em] text-ink">
            <span>VENT</span>
            <span>SMART</span>
          </span>
        </Link>
        <span className="mt-2 inline-block rounded border border-brand-border bg-brand-surface px-2 py-0.5 text-[9px] font-extrabold tracking-[0.08em] text-brand">
          ADMIN PANEL
        </span>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors ${
                active
                  ? "bg-brand-surface text-brand before:absolute before:-left-3 before:top-2 before:bottom-2 before:w-1 before:rounded-r before:bg-brand"
                  : "text-muted hover:bg-slate-50 hover:text-ink"
              }`}
            >
              <Icon>{item.icon}</Icon>
              <span className="flex min-w-0 flex-col">
                <span className={`text-[13px] ${active ? "font-bold" : "font-semibold"}`}>{item.title}</span>
                {active && <span className="truncate text-[10.5px] font-medium text-brand/70">{item.subtitle}</span>}
              </span>
              {item.live && (
                <span className="ml-auto">
                  <LivePill />
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-2.5 border-t border-dashed border-slate-200 p-3">
        <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2.5">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-extrabold text-white">
              {user?.initials}
            </span>
            <span className="min-w-0 leading-tight">
              {user ? (
                <span className="block truncate text-[12.5px] font-bold text-ink">{user.name}</span>
              ) : (
                <span className="block h-3 w-24 animate-pulse rounded bg-slate-100" />
              )}
              <span className="block text-[10.5px] text-muted">Administrador</span>
            </span>
          </div>
          <form action={logout}>
            <button type="submit" title="Cerrar sesión" className="cursor-pointer text-faint transition-colors hover:text-ink">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
              </svg>
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}

export function GateControlButton() {
  return (
    <Link
      href="/staff"
      className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-[12.5px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] transition-all hover:-translate-y-px hover:bg-brand-dark"
    >
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="11" width="18" height="11" rx="2" />
        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
      </svg>
      Control de Puerta
    </Link>
  );
}

/** Selector del festival que se está viendo; se guarda en una cookie (ver app/admin/actions.ts). */
function EventPicker({ events, selected }: { events?: NavEvent[]; selected?: string }) {
  const [pending, startTransition] = useTransition();

  if (!events) return <span className="h-9 w-56 animate-pulse rounded-lg bg-slate-100" />;
  if (events.length === 0) return <span className="text-[12.5px] font-semibold text-muted">Sin eventos registrados</span>;

  return (
    <label className="relative flex items-center" title="Seleccionar festival">
      <svg className="pointer-events-none absolute left-3 text-ink" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5">
        <polyline points="6 9 12 15 18 9" />
      </svg>
      <select
        value={selected ?? events[0].slug}
        disabled={pending}
        onChange={(e) => {
          const slug = e.target.value;
          startTransition(() => selectEvent(slug));
        }}
        className="cursor-pointer disabled:cursor-wait disabled:opacity-60 appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-[12.5px] font-bold text-ink outline-none transition-colors hover:border-slate-300 focus:border-brand"
      >
        {events.map((e) => (
          <option key={e.slug} value={e.slug}>
            {e.name}
            {e.status === "live" ? " (En Vivo)" : e.status === "done" ? " (Finalizado)" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

export function AdminTopBar({ events, selected }: { events?: NavEvent[]; selected?: string }) {
  return <TopBarView pathname={usePathname()} events={events} selected={selected} />;
}

export function AdminTopBarFallback() {
  return <TopBarView pathname={null} />;
}

function TopBarView({ pathname, events, selected }: { pathname: string | null; events?: NavEvent[]; selected?: string }) {
  const current = items.find((i) => isActive(pathname, i.href)) ?? items[0];
  // El selector de festival no aplica a las secciones que no dependen de un evento.
  const hidePicker = current.href === "/admin/eventos" || current.href === "/admin/usuarios" || current.href === "/admin/mensajes";
  const showGate = current.href === "/admin/accesos" || current.href === "/admin/reportes";

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="flex h-16 items-center gap-5 px-6 max-sm:px-4">
        {!hidePicker && <EventPicker events={events} selected={selected} />}

        {current.href !== "/admin" && (
          <p className="text-[12px] max-md:hidden">
            <span className="font-semibold text-muted">Panel Admin</span>
            <span className="mx-1.5 text-faint">›</span>
            <span className="font-bold text-ink">{current.title}</span>
          </p>
        )}

        <div className="ml-auto flex items-center gap-4">
          {showGate && <GateControlButton />}
        </div>
      </div>

      {/* Navegación compacta cuando no hay sidebar */}
      <nav className="flex gap-1 overflow-x-auto border-t border-slate-100 px-4 py-2 [scrollbar-width:none] lg:hidden">
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold ${
                active ? "bg-brand text-white" : "text-muted hover:bg-slate-100"
              }`}
            >
              {item.title}
              {item.live && !active && <LivePill />}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
