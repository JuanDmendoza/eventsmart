"use client"; // Los error boundaries son Client Components

import { useEffect } from "react";
import "./globals.css";

/**
 * Error en el layout raíz: reemplaza todo el documento, así que trae su propio <html>, <body> y estilos
 * (sin las fuentes de next/font del layout: usa las del sistema). No admite `metadata`: el título va con <title>.
 * Solo usa colores estándar de Tailwind y no importa componentes de la app: debe verse bien aunque falle lo demás.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : undefined;

  return (
    <html lang="es">
      <body className="flex min-h-screen items-center justify-center bg-slate-50 px-4 font-sans text-slate-900 antialiased">
        <title>Algo salió mal · EventSmart</title>
        <main className="w-full max-w-[440px] rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-[64px] font-extrabold leading-none text-blue-600">500</p>
          <h1 className="mt-3 text-[22px] font-extrabold">EventSmart no está disponible</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-slate-500">
            Tuvimos un problema al cargar la aplicación. Intenta de nuevo en unos segundos.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => retry()}
              className="rounded-xl bg-blue-600 px-4 py-2.5 text-[13px] font-bold text-white hover:bg-blue-700"
            >
              Intentar de nuevo
            </button>
            {/* <a> y no <Link>: si el layout falló, conviene una carga completa de la página. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="rounded-xl border border-slate-200 px-4 py-2.5 text-[13px] font-bold hover:bg-slate-50">
              Ir al inicio
            </a>
          </div>
          {digest && (
            <p className="mt-5 text-[11px] text-slate-400">
              Código de referencia: <span className="font-mono">{digest}</span>
            </p>
          )}
        </main>
      </body>
    </html>
  );
}
