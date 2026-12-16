import NavAccount, { NavUserLinks } from "@/components/layout/NavAccount";
import Navbar from "@/components/layout/Navbar";
import SiteFooter from "@/components/layout/SiteFooter";
import { SKIP_TARGET } from "@/components/layout/skipLink";

type InfoPageProps = {
  title: string;
  /** Palabra del título que va en tipografía script, como en el resto del sitio. */
  accent: string;
  intro: string;
  /** Texto completo de la fecha de actualización ("Última actualización: …"), ya traducido. */
  updated?: string;
  children: React.ReactNode;
};

/** Estructura común de las páginas informativas (términos, privacidad, soporte). */
export default function InfoPage({ title, accent, intro, updated, children }: InfoPageProps) {
  return (
    <>
      <Navbar active={null} userLinks={<NavUserLinks />} account={<NavAccount />} />

      <section className="relative overflow-hidden bg-linear-to-r from-brand via-blue-600 to-sky-700">
        <div aria-hidden="true" className="pointer-events-none absolute -left-20 top-0 size-[360px] rounded-full bg-white/10 blur-3xl" />
        <div className="relative mx-auto max-w-[1320px] px-4 py-9 text-white md:px-7 md:py-12">
          <h1 className="text-[28px] font-extrabold tracking-[-0.02em] md:text-[34px]">
            {title}{" "}
            <span className="inline-block align-[-3px] font-script text-[1.35em] font-normal tracking-normal">{accent}</span>
          </h1>
          <p className="mt-1 max-w-[520px] text-[13.5px] leading-relaxed text-white/90">{intro}</p>
          {updated && <p className="mt-3 text-[11.5px] font-semibold text-white/85">{updated}</p>}
        </div>
      </section>

      <main id={SKIP_TARGET} className="flex-1 bg-slate-50 pb-14">
        <div className="mx-auto max-w-[860px] px-4 pt-6 md:px-7 md:pt-10">{children}</div>
      </main>

      <SiteFooter />
    </>
  );
}

export type InfoSection = { title: string; body: readonly string[] };

/** Lista numerada de secciones de texto legal. */
export function InfoSections({ sections }: { sections: readonly InfoSection[] }) {
  return (
    <div className="space-y-4">
      {sections.map((s, i) => (
        <section key={s.title} aria-labelledby={`seccion-${i + 1}`} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
          <h2 id={`seccion-${i + 1}`} className="text-[15px] font-extrabold text-ink">
            <span className="mr-2 text-brand">{i + 1}.</span>
            {s.title}
          </h2>
          {s.body.map((p) => (
            <p key={p} className="mt-2 text-[13px] leading-relaxed text-muted">
              {p}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}
