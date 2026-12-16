"use client";

import { useEffect, useRef } from "react";

/* =========================================================
   Verificación anti-bots con Cloudflare Turnstile.
   Va dentro de un <form>: Turnstile agrega el campo oculto
   "captchaToken" con el token, que la server action lee.
   Sin NEXT_PUBLIC_TURNSTILE_SITE_KEY no se muestra nada
   (desarrollo): el servidor tampoco lo exige entonces.
   ========================================================= */

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** Nombre del campo del formulario con el token (lo leen lib/captcha.ts y las acciones de cuenta). */
export const CAPTCHA_FIELD = "captchaToken";

type Turnstile = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let scriptPromise: Promise<Turnstile> | null = null;

/** Carga el script de Turnstile una sola vez por página. */
function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile no se cargó.")));
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error("No se pudo cargar la verificación de seguridad."));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/**
 * Widget de Turnstile. `resetKey`: cada vez que cambia (p. ej. el estado de la acción tras un envío),
 * se pide un token nuevo, porque cada token sirve una sola vez.
 */
export default function Captcha({ resetKey, className = "" }: { resetKey?: unknown; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);

  useEffect(() => {
    if (!SITE_KEY || !box.current) return;
    let cancelled = false;
    const el = box.current;
    loadTurnstile()
      .then((t) => {
        if (cancelled || widget.current) return;
        widget.current = t.render(el, {
          sitekey: SITE_KEY,
          "response-field-name": CAPTCHA_FIELD,
          // Mismo idioma que la página (<html lang>, que pone el layout de cada sección).
          language: document.documentElement.lang === "en" ? "en" : "es",
          theme: "light",
          size: "flexible",
        });
      })
      .catch((err) => console.error(`[captcha] ${err instanceof Error ? err.message : err}`));
    return () => {
      cancelled = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, []);

  useEffect(() => {
    if (resetKey !== undefined && widget.current) window.turnstile?.reset(widget.current);
  }, [resetKey]);

  if (!SITE_KEY) return null;
  return <div ref={box} className={`min-h-[65px] ${className}`} />;
}
