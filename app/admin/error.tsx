"use client"; // Los error boundaries son Client Components

import Link from "next/link";
import { useEffect } from "react";
import ErrorState, { digestOf, primaryButton, secondaryButton } from "@/components/layout/ErrorState";

/**
 * Error en una sección del panel. Va dentro de app/admin/layout.tsx, así que la barra lateral y el
 * selector de evento siguen disponibles para moverse a otra sección.
 */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <ErrorState
      fullScreen={false}
      code="500"
      title="No se pudo cargar esta"
      accent="sección"
      message="Puede ser un fallo momentáneo de la conexión con la base de datos. Intenta de nuevo o elige otra sección del menú."
      digest={digestOf(error)}
    >
      <button type="button" onClick={() => retry()} className={primaryButton}>
        Intentar de nuevo
      </button>
      <Link href="/admin" className={secondaryButton}>
        Ir al dashboard
      </Link>
    </ErrorState>
  );
}
