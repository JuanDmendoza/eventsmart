import Link from "next/link";

type ErrorStateProps = {
  /** Número grande de fondo: "404", "500"… */
  code: string;
  title: string;
  /** Palabra del título en tipografía script, como en el resto del sitio. */
  accent?: string;
  message: string;
  /** Identificador del error en el servidor (error.digest), para buscarlo en los logs. */
  digest?: string;
  /** Acciones: botones o enlaces. Por defecto, volver al inicio. */
  children?: React.ReactNode;
  /** Textos fijos (la parte pública los pasa traducidos; el panel usa los de español por defecto). */
  labels?: { goHome: string; referenceCode: string };
  /** Ocupa toda la pantalla (páginas sueltas) o solo el área de contenido (dentro del panel). */
  fullScreen?: boolean;
};

/**
 * Pantalla común de "no encontrado" y "algo salió mal". Sin estado ni efectos: sirve tanto en
 * not-found.tsx (Server Component) como en los error.tsx (Client Components).
 */
const ES_LABELS = { goHome: "Ir al inicio", referenceCode: "Código de referencia:" };

export default function ErrorState({ code, title, accent, message, digest, children, fullScreen = true, labels = ES_LABELS }: ErrorStateProps) {
  // Dentro del panel ya hay un <main> (app/admin/layout.tsx): ahí basta un <section>.
  const Root = fullScreen ? "main" : "section";
  return (
    <Root id={fullScreen ? "contenido" : undefined} className={`flex flex-1 items-center justify-center px-4 ${fullScreen ? "min-h-screen bg-slate-50 py-16" : "py-12"}`}>
      <div className="relative w-full max-w-[460px] overflow-hidden rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 left-1/2 size-[260px] -translate-x-1/2 rounded-full bg-brand/10 blur-3xl" />
        <p aria-hidden="true" className="relative font-display text-[72px] leading-none tracking-wide text-brand/90">
          {code}
        </p>
        <h1 className="relative mt-3 text-[22px] font-extrabold tracking-[-0.02em] text-ink">
          {title}
          {accent && (
            <>
              {" "}
              <span className="inline-block align-[-3px] font-script text-[1.35em] font-normal tracking-normal text-brand">{accent}</span>
            </>
          )}
        </h1>
        <p className="relative mt-2 text-[13.5px] leading-relaxed text-muted">{message}</p>

        <div className="relative mt-6 flex flex-wrap justify-center gap-2.5">
          {children ?? (
            <Link href="/" className={primaryButton}>
              {labels.goHome}
            </Link>
          )}
        </div>

        {digest && (
          <p className="relative mt-5 text-[11px] text-muted">
            {labels.referenceCode} <span className="font-mono">{digest}</span>
          </p>
        )}
      </div>
    </Root>
  );
}

export const primaryButton =
  "inline-flex items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-[13px] font-bold text-white shadow-sm transition hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

export const secondaryButton =
  "inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[13px] font-bold text-ink transition hover:border-brand-border hover:bg-brand-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

/** error.digest si el valor lanzado lo trae (errores de Server Components). */
export const digestOf = (error: unknown) =>
  error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : undefined;
