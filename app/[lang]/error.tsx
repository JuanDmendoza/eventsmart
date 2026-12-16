"use client"; // Los error boundaries son Client Components

import { useEffect } from "react";
import { useT } from "@/components/i18n/I18nProvider";
import Link from "@/components/i18n/Link";
import ErrorState, { digestOf, primaryButton, secondaryButton } from "@/components/layout/ErrorState";

/**
 * Error inesperado al renderizar una página. El layout de app/[lang] sigue en pie; si el que falla es él,
 * responde app/global-error.tsx. En producción el mensaje del servidor no llega al navegador:
 * solo el `digest`, que permite encontrar el error en los logs.
 */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useT();
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <ErrorState
      code="500"
      title={t.errors.errorTitle}
      accent={t.errors.errorAccent}
      message={t.errors.errorMessage}
      digest={digestOf(error)}
      labels={{ goHome: t.common.goHome, referenceCode: t.common.referenceCode }}
    >
      <button type="button" onClick={() => retry()} className={primaryButton}>
        {t.common.tryAgain}
      </button>
      <Link href="/" className={secondaryButton}>
        {t.common.goHome}
      </Link>
    </ErrorState>
  );
}
