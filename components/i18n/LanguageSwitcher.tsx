"use client";

import NextLink from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { locales, switchLocalePath } from "@/lib/i18n";
import { useLocale, useT } from "./I18nProvider";

/* =========================================================
   Selector de idioma: enlaces a la misma página en cada idioma.
   Son enlaces (no un <select>): funcionan sin JavaScript y los
   lectores de pantalla los anuncian con su idioma (hrefLang/lang).
   Al abrir la página en el otro idioma, el proxy guarda la
   elección en la cookie NEXT_LOCALE.
   ========================================================= */

function Links({ className }: { className: string }) {
  const locale = useLocale();
  const t = useT();
  const pathname = usePathname();
  const search = useSearchParams().toString();

  return (
    <nav aria-label={t.language.label} className={`flex items-center gap-0.5 ${className}`}>
      {locales.map((l) => {
        const current = l === locale;
        const href = `${switchLocalePath(pathname, l)}${search ? `?${search}` : ""}`;
        return current ? (
          <span key={l} aria-current="true" lang={l} className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-extrabold uppercase text-ink">
            {l}
            <span className="sr-only normal-case"> ({t.language.names[l]})</span>
          </span>
        ) : (
          <NextLink
            key={l}
            href={href}
            hrefLang={l}
            lang={l}
            // Sin prefetch: no vale la pena precargar cada página en el otro idioma.
            prefetch={false}
            className="rounded-md px-2 py-1 text-[11px] font-extrabold uppercase text-muted transition-colors hover:bg-slate-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
          >
            {/* El nombre accesible empieza por el texto visible ("EN"), como pide WCAG 2.5.3. */}
            {l}
            <span className="sr-only normal-case"> ({t.language.names[l]})</span>
          </NextLink>
        );
      })}
    </nav>
  );
}

/** Va en el navbar y el pie de página. Lee la URL actual, por eso va dentro de <Suspense>. */
export default function LanguageSwitcher({ className = "" }: { className?: string }) {
  return (
    <Suspense fallback={<span className={`inline-block h-6 w-14 ${className}`} />}>
      <Links className={className} />
    </Suspense>
  );
}
