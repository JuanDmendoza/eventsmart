"use client";

import { useT } from "@/components/i18n/I18nProvider";
import Link from "@/components/i18n/Link";
import ErrorState, { primaryButton, secondaryButton } from "@/components/layout/ErrorState";

/**
 * 404 de la parte pública: URLs que no existen (ver [...rest]/page.tsx) y llamadas a notFound().
 * Next la envía con cada página; es Client Component solo para leer el idioma del contexto.
 */
export default function NotFound() {
  const t = useT();
  return (
    <>
      <title>{t.meta.title(t.meta.notFound)}</title>
      <ErrorState
        code="404"
        title={t.errors.notFoundTitle}
        accent={t.errors.notFoundAccent}
        message={t.errors.notFoundMessage}
        labels={{ goHome: t.common.goHome, referenceCode: t.common.referenceCode }}
      >
        <Link href="/" className={primaryButton}>
          {t.errors.seeEvents}
        </Link>
        <Link href="/soporte" className={secondaryButton}>
          {t.errors.support}
        </Link>
      </ErrorState>
    </>
  );
}
