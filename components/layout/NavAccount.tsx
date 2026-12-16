"use client";

import { Suspense } from "react";
import { logout } from "@/app/[lang]/(auth)/actions";
import { useT } from "@/components/i18n/I18nProvider";
import Link from "@/components/i18n/Link";
import type { Dictionary } from "@/lib/i18n";
import type { UserRole } from "@/lib/types";
import { GuestActions, navLinkClass } from "./Navbar";
import { useNavSession } from "./SessionProvider";

/* =========================================================
   Zona de cuenta del navbar. La sesión viene del layout raíz
   (<SessionProvider>), que se resuelve una sola vez: solo la
   primera carga muestra el esqueleto; al navegar entre páginas
   la cuenta aparece al instante.
   Se pasa al <Navbar account={<NavAccount />} />.
   ========================================================= */

/** Acceso a su área para quien no es cliente. Los clientes usan el link "Mis Boletos" de la barra. */
const areaLabel = (role: UserRole, t: Dictionary) => (role === "admin" ? t.nav.adminArea : role === "staff" ? t.nav.staffArea : null);

/** Misma regla que `homeFor` en lib/auth (que es solo de servidor). */
const homeFor = (role: UserRole) => (role === "admin" ? "/admin" : role === "staff" ? "/staff" : "/mis-boletos");

function TicketsLink({ active }: { active: boolean }) {
  const t = useT();
  const { user, ticketCount } = useNavSession();
  if (user?.role !== "user") return null;
  return (
    <Link href="/mis-boletos" className={navLinkClass(active)} aria-current={active ? "page" : undefined}>
      {t.nav.myTickets}
      {ticketCount > 0 && (
        <span className="flex size-4 items-center justify-center rounded-full bg-brand text-[9px] font-bold text-white">
          <span aria-hidden="true">{ticketCount}</span>
          <span className="sr-only">{t.nav.activeTickets(ticketCount)}</span>
        </span>
      )}
    </Link>
  );
}

/** Link "Mis Boletos" del navbar: solo para clientes con sesión, en todas las páginas. Va como `userLinks`. */
export function NavUserLinks({ active = false }: { active?: boolean }) {
  return (
    <Suspense fallback={null}>
      <TicketsLink active={active} />
    </Suspense>
  );
}

function AccountContent() {
  const t = useT();
  const { user } = useNavSession();
  if (!user) return <GuestActions />;

  const area = areaLabel(user.role, t);
  return (
    <div className="flex items-center gap-2 md:gap-3">
      {area && (
        <Link
          href={homeFor(user.role)}
          className="rounded-lg bg-brand px-3 py-2 text-[12.5px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] transition-all hover:-translate-y-px hover:bg-brand-dark md:px-4 md:text-[13px]"
        >
          {area}
        </Link>
      )}
      <Link
        href="/perfil"
        className="flex items-center gap-2 rounded-lg transition-opacity hover:opacity-80"
        title={t.nav.profileTitle(user.name)}
      >
        {/* Nombre del enlace en texto (no aria-label): así coincide con lo que se ve (WCAG 2.5.3). */}
        <span className="sr-only">{t.nav.profileTitle(user.name)}</span>
        <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full border border-brand-border bg-brand-surface text-[11px] font-extrabold text-brand">
          {user.initials}
        </span>
        <span aria-hidden="true" className="max-w-[140px] truncate text-[13px] font-bold text-ink max-lg:hidden">
          {user.name}
        </span>
      </Link>
      <form action={logout}>
        <button
          type="submit"
          title={t.nav.logout}
          aria-label={t.nav.logout}
          className="flex cursor-pointer items-center rounded-lg p-2 text-muted transition-colors hover:bg-slate-100 hover:text-ink"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
          </svg>
        </button>
      </form>
    </div>
  );
}

/** Mientras se lee la sesión (solo en la carga inicial): un espacio neutro, para que no parpadee "Iniciar Sesión". */
function AccountSkeleton() {
  const t = useT();
  return (
    <div className="flex h-9 items-center gap-2" aria-busy="true" aria-label={t.nav.loadingAccount} role="status">
      <span className="h-9 w-28 animate-pulse rounded-lg bg-slate-100" />
      <span className="size-8 animate-pulse rounded-full bg-slate-100" />
    </div>
  );
}

export default function NavAccount() {
  return (
    <Suspense fallback={<AccountSkeleton />}>
      <AccountContent />
    </Suspense>
  );
}
