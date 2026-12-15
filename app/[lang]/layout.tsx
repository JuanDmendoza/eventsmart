import type { Metadata } from "next";
import { notFound } from "next/navigation";
import I18nProvider from "@/components/i18n/I18nProvider";
import RootDocument from "@/components/layout/RootDocument";
import SessionProvider from "@/components/layout/SessionProvider";
import { SKIP_TARGET } from "@/components/layout/skipLink";
import { getDictionary, isLocale, locales } from "@/lib/i18n";
import { getNavSession } from "@/lib/navSession";

// Las dos versiones de idioma se generan en el build (con Cache Components, cada root param necesita al menos un valor).
export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  const t = getDictionary(isLocale(lang) ? lang : "es");
  return {
    // Base de las URL absolutas de la metadata (enlaces alternos por idioma, Open Graph).
    metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
    title: "EventSmart",
    description: t.meta.siteDescription,
  };
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getDictionary(lang);

  return (
    <RootDocument lang={lang}>
      {/* Primer elemento enfocable: salta el navbar y va directo al contenido (WCAG 2.4.1). */}
      <a
        href={`#${SKIP_TARGET}`}
        className="sr-only z-300 rounded-lg bg-brand px-4 py-2.5 text-[13px] font-bold text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        {t.common.skipToContent}
      </a>
      <I18nProvider locale={lang}>
        {/* La sesión se pide aquí (sin await) y se reutiliza en cada navegación: el navbar no vuelve a esperar. */}
        <SessionProvider session={getNavSession()}>{children}</SessionProvider>
      </I18nProvider>
    </RootDocument>
  );
}
