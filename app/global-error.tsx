"use client"; // Los error boundaries son Client Components

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { splitLocale } from "@/lib/i18n/config";
import "./globals.css";

/* Textos propios (sin el diccionario ni el contexto de idioma): este archivo no debe depender del resto de la app. */
const TEXT = {
  es: {
    title: "Algo salió mal · EventSmart",
    heading: "EventSmart no está disponible",
    message: "Tuvimos un problema al cargar la aplicación. Intenta de nuevo en unos segundos.",
    retry: "Intentar de nuevo",
    home: "Ir al inicio",
    reference: "Código de referencia:",
  },
  en: {
    title: "Something went wrong · EventSmart",
    heading: "EventSmart is unavailable",
    message: "We had a problem loading the app. Try again in a few seconds.",
    retry: "Try again",
    home: "Go home",
    reference: "Reference code:",
  },
};

/**
 * Error en el layout raíz: reemplaza todo el documento, así que trae su propio <html>, <body> y estilos
 * (sin las fuentes de next/font del layout: usa las del sistema). No admite `metadata`: el título va con <title>.
 * Solo usa colores estándar de Tailwind y no importa componentes de la app: debe verse bien aunque falle lo demás.
 * El idioma sale de la URL (/en/… → inglés); el panel de admin y el de staff van en español.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const lang = splitLocale(usePathname() ?? "/").locale === "en" ? "en" : "es";
  const t = TEXT[lang];
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : undefined;

  return (
    <html lang={lang}>
      <body className="flex min-h-screen items-center justify-center bg-slate-50 px-4 font-sans text-slate-900 antialiased">
        <title>{t.title}</title>
        <main className="w-full max-w-[440px] rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p aria-hidden="true" className="text-[64px] font-extrabold leading-none text-blue-600">
            500
          </p>
          <h1 className="mt-3 text-[22px] font-extrabold">{t.heading}</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-slate-600">{t.message}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => retry()}
              className="rounded-xl bg-blue-600 px-4 py-2.5 text-[13px] font-bold text-white hover:bg-blue-700"
            >
              {t.retry}
            </button>
            {/* <a> y no <Link>: si el layout falló, conviene una carga completa de la página. */}
            <a href={`/${lang}`} className="rounded-xl border border-slate-200 px-4 py-2.5 text-[13px] font-bold hover:bg-slate-50">
              {t.home}
            </a>
          </div>
          {digest && (
            <p className="mt-5 text-[11px] text-slate-500">
              {t.reference} <span className="font-mono">{digest}</span>
            </p>
          )}
        </main>
      </body>
    </html>
  );
}
