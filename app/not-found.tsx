import type { Metadata } from "next";
import Link from "next/link";
import ErrorState, { primaryButton, secondaryButton } from "@/components/layout/ErrorState";

export const metadata: Metadata = {
  title: "Página no encontrada · EventSmart",
};

/**
 * 404 de toda la app: URLs que no existen y llamadas a notFound() sin un not-found.tsx más cercano.
 * Next la envía con cada página, así que es un Server Component sin piezas interactivas.
 */
export default function NotFound() {
  return (
    <ErrorState
      code="404"
      title="Página no"
      accent="encontrada"
      message="El enlace puede estar mal escrito o el evento ya no está disponible."
    >
      <Link href="/" className={primaryButton}>
        Ver eventos
      </Link>
      <Link href="/soporte" className={secondaryButton}>
        Soporte
      </Link>
    </ErrorState>
  );
}
