"use client";

import { useT } from "@/components/i18n/I18nProvider";
import LanguageSwitcher from "@/components/i18n/LanguageSwitcher";
import Link from "@/components/i18n/Link";

/* =========================================================
   EventSmart — Navbar
   Altura fija (h-16) para que el preloader se ubique justo
   debajo y la transición a la app no mueva nada.
   ========================================================= */

export function BrandLogo({ className = "" }: { className?: string }) {
  const t = useT();
  return (
    <Link
      href="/"
      className={`flex select-none items-center gap-0.5 rounded-md transition-transform duration-250 ease-spring hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand ${className}`}
      aria-label={t.nav.home}
    >
      <span aria-hidden="true" className="inline-block -translate-y-0.5 font-script text-[46px] leading-[0.65] text-ink">
        E
      </span>
      <span aria-hidden="true" className="-mt-0.5 flex flex-col font-display text-[14.5px] uppercase leading-[0.82] tracking-[0.04em] text-ink">
        <span>VENT</span>
        <span>SMART</span>
      </span>
    </Link>
  );
}

export type NavSection = "explorar" | "boletos" | "contacto";

type NavbarProps = {
  /** `false` muestra solo el logo (durante el preloader); el resto aparece con un fundido. */
  ready?: boolean;
  search?: string;
  onSearch?: (value: string) => void;
  active?: NavSection | null;
  /** Links que dependen de la sesión (p. ej. <NavUserLinks />). Llegan como prop porque la sesión se lee en el servidor. */
  userLinks?: React.ReactNode;
  /**
   * Zona de cuenta a la derecha. Las páginas pasan <NavAccount />; llega como prop porque el navbar
   * también se usa dentro de componentes cliente.
   */
  account?: React.ReactNode;
};

/** Estilo de un link de la barra; el activo lleva subrayado azul. */
export const navLinkClass = (active: boolean) =>
  `relative flex items-center gap-1.5 whitespace-nowrap rounded py-1.5 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
    active
      ? "text-brand after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded after:bg-brand"
      : "text-muted hover:text-ink"
  }`;

/** Botones para quien no ha iniciado sesión. */
export function GuestActions() {
  const t = useT();
  return (
    <div className="flex items-center gap-1.5 md:gap-3">
      <Link
        href="/login"
        className="rounded-lg px-2.5 py-2 text-[12.5px] font-bold text-ink md:px-3.5 md:text-[13px] transition-colors hover:bg-slate-100"
      >
        {t.nav.login}
      </Link>
      <Link
        href="/registro"
        className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-[12.5px] md:px-4 md:py-2.5 md:text-[13px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] transition-all hover:-translate-y-px hover:bg-brand-dark"
      >
        <svg aria-hidden="true" className="max-sm:hidden" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="8.5" cy="7" r="4" />
          <line x1="20" y1="8" x2="20" y2="14" />
          <line x1="23" y1="11" x2="17" y2="11" />
        </svg>
        {t.nav.register}
      </Link>
    </div>
  );
}

export default function Navbar({ ready = true, search, onSearch, active = "explorar", userLinks, account }: NavbarProps) {
  const t = useT();
  const links: { id: NavSection; label: string; href: string }[] = [
    { id: "explorar", label: t.nav.explore, href: "/" },
    { id: "contacto", label: t.nav.contact, href: "/contacto" },
  ];

  const reveal = `transition-all duration-500 ease-smooth ${
    ready ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-1 opacity-0"
  }`;

  return (
    <header className="sticky top-0 z-150 h-16 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      {/*
        Tres zonas: izquierda y derecha crecen por igual (basis-0) y la búsqueda queda en el centro.
        Así la posición de cada pieza no depende del ancho de las demás (p. ej. de la cuenta, que
        carga después) y el navbar no se corre al cambiar de página.
        Mientras corre el preloader (ready=false) lo oculto también sale del orden de tabulación (inert).
      */}
      <div className="mx-auto flex h-full max-w-[1320px] items-center gap-4 px-4 md:gap-10 md:px-7">
        <div className="flex flex-1 basis-0 items-center gap-4 md:gap-10">
          <BrandLogo />

          <nav aria-label={t.nav.main} className={`flex items-center gap-6 max-[860px]:hidden ${reveal}`} inert={!ready}>
            {links.map((l) => (
              <Link key={l.id} href={l.href} className={navLinkClass(l.id === active)} aria-current={l.id === active ? "page" : undefined}>
                {l.label}
              </Link>
            ))}
            {userLinks}
          </nav>
        </div>

        {onSearch && (
          <div role="search" className={`relative flex w-full max-w-[360px] shrink items-center max-[860px]:hidden ${reveal}`} inert={!ready}>
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 text-faint"
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="search"
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              placeholder={t.nav.search}
              aria-label={t.nav.searchLabel}
              className="w-full rounded-full border border-transparent bg-slate-100 py-2 pl-9 pr-4 text-[13px] text-ink outline-none transition-all placeholder:text-muted focus:border-brand focus:bg-white focus:ring-3 focus:ring-brand/12"
            />
          </div>
        )}

        <div className={`flex flex-1 basis-0 shrink-0 items-center justify-end gap-2 md:gap-3 ${reveal}`} inert={!ready}>
          <LanguageSwitcher />
          {account ?? <GuestActions />}
        </div>
      </div>
    </header>
  );
}
