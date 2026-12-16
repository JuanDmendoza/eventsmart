import Link from "@/components/i18n/Link";
import InfoPage from "@/components/layout/InfoPage";
import { getPageDictionary } from "@/lib/i18n/page";
import { metadataFor } from "@/lib/i18n/metadata";

export const generateMetadata = metadataFor("/soporte", (t) => t.meta.support);

export default async function SoportePage() {
  const { t } = await getPageDictionary();
  const page = t.info.support;
  return (
    <InfoPage title={page.title} accent={page.accent} intro={page.intro}>
      <div className="space-y-3">
        {page.topics.map((topic) => (
          <details key={topic.title} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <summary className="flex cursor-pointer list-none items-center justify-between rounded text-[14px] font-extrabold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              {topic.title}
              <span aria-hidden="true" className="text-brand transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">{topic.text}</p>
          </details>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-border bg-brand-surface p-5">
        <div>
          <p className="text-[14px] font-extrabold text-ink">{page.notFound}</p>
          <p className="text-[12.5px] text-muted">{page.reply}</p>
        </div>
        <Link
          href="/contacto"
          className="rounded-lg bg-brand px-4 py-2.5 text-[13px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] transition-all hover:-translate-y-px hover:bg-brand-dark"
        >
          {page.contactTeam}
        </Link>
      </div>
    </InfoPage>
  );
}
