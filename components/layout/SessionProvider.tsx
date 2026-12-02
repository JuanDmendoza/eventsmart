"use client";

import { createContext, use } from "react";
import type { SessionUser } from "@/lib/auth";

/* =========================================================
   Sesión del navbar, compartida por todas las páginas.
   El layout raíz la pide UNA vez (como promesa) y no se vuelve
   a renderizar al navegar, así que al ir de Explorar a Contacto
   la cuenta ya está resuelta y el navbar se pinta al instante.
   Al iniciar/cerrar sesión, la server action cambia las cookies
   y Next vuelve a renderizar los layouts: la promesa se renueva.
   ========================================================= */

export type NavSession = {
  user: SessionUser | null;
  /** Boletos vigentes (solo clientes). */
  ticketCount: number;
};

const SessionContext = createContext<Promise<NavSession> | null>(null);

export default function SessionProvider({ session, children }: { session: Promise<NavSession>; children: React.ReactNode }) {
  return <SessionContext value={session}>{children}</SessionContext>;
}

/** Lee la sesión; suspende solo la primera vez (en la carga inicial). Usar dentro de <Suspense>. */
export function useNavSession(): NavSession {
  const session = use(SessionContext);
  if (!session) throw new Error("useNavSession debe usarse dentro de <SessionProvider>.");
  return use(session);
}
