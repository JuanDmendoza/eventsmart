"use client"; // Los error boundaries son Client Components

import Link from "next/link";
import { useEffect } from "react";
import ErrorState, { digestOf, primaryButton, secondaryButton } from "@/components/layout/ErrorState";

/**
 * Error inesperado al renderizar una página. El layout raíz sigue en pie; si el que falla es él,
 * responde app/global-error.tsx. En producción el mensaje del servidor no llega al navegador:
 * solo el `digest`, que permite encontrar el error en los logs.
 */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <ErrorState
      code="500"
      title="Algo salió"
      accent="mal"
      message="No pudimos cargar esta página. Intenta de nuevo; si el problema sigue, escríbenos desde Contacto."
      digest={digestOf(error)}
    >
      <button type="button" onClick={() => retry()} className={primaryButton}>
        Intentar de nuevo
      </button>
      <Link href="/" className={secondaryButton}>
        Ir al inicio
      </Link>
    </ErrorState>
  );
}
