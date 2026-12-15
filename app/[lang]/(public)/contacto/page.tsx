import NavAccount, { NavUserLinks } from "@/components/layout/NavAccount";
import Navbar from "@/components/layout/Navbar";
import SiteFooter from "@/components/layout/SiteFooter";
import { SKIP_TARGET } from "@/components/layout/skipLink";
import MobileTabBar from "@/components/tickets/MobileTabBar";
import ContactForm from "@/components/contact/ContactForm";
import { contactChannels } from "@/components/contact/contactData";
import { getPageDictionary } from "@/lib/i18n/page";
import { metadataFor } from "@/lib/i18n/metadata";

export const generateMetadata = metadataFor("/contacto", (t) => t.meta.contact);

const icons: Record<(typeof contactChannels)[number]["id"], React.ReactNode> = {
  email: (
    <>
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <polyline points="22 6 12 13 2 6" />
    </>
  ),
  phone: <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />,
  whatsapp: <path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.5A8.5 8.5 0 1 1 21 11.5z" />,
  office: (
    <>
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </>
  ),
};

export default async function ContactoPage() {
  const { t } = await getPageDictionary();
  return (
    <>
      <Navbar active="contacto" userLinks={<NavUserLinks />} account={<NavAccount />} />

      <section className="relative overflow-hidden bg-linear-to-r from-brand via-blue-600 to-sky-700">
        <div aria-hidden="true" className="pointer-events-none absolute -left-20 top-0 size-[360px] rounded-full bg-white/10 blur-3xl" />
        <div className="relative mx-auto max-w-[1320px] px-4 py-9 text-white md:px-7 md:py-12">
          <h1 className="text-[28px] font-extrabold tracking-[-0.02em] md:text-[34px]">
            {t.contact.titleLead}{" "}
            <span className="inline-block align-[-3px] font-script text-[1.35em] font-normal tracking-normal">{t.contact.titleAccent}</span>
            {t.contact.titleEnd}
          </h1>
          <p className="mt-1 max-w-[480px] text-[13.5px] leading-relaxed text-white/90">{t.contact.intro}</p>
        </div>
      </section>

      <main id={SKIP_TARGET} className="flex-1 bg-slate-50 pb-24 md:pb-14">
        <div className="mx-auto grid max-w-[1320px] gap-8 px-4 pt-6 md:px-7 md:pt-10 lg:grid-cols-[1fr_1.15fr]">
          <div className="space-y-6">
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {contactChannels.map((c) => (
                <li key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-lg border border-brand-border bg-brand-surface text-brand">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                      {icons[c.id]}
                    </svg>
                  </span>
                  <h2 className="mt-3 text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted">{t.contact.channels[c.id].title}</h2>
                  <p className="mt-0.5 text-[14px] font-extrabold text-ink">{c.value}</p>
                  <p className="text-[11.5px] text-muted">{t.contact.channels[c.id].note}</p>
                </li>
              ))}
            </ul>

            <section aria-labelledby="faq" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 id="faq" className="text-[15px] font-extrabold text-ink">
                {t.contact.faqTitle}
              </h2>
              <div className="mt-2 divide-y divide-slate-100">
                {t.contact.faq.map((f) => (
                  <details key={f.q} className="group py-3">
                    <summary className="flex cursor-pointer list-none items-center justify-between rounded text-[13px] font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                      {f.q}
                      <span aria-hidden="true" className="text-brand transition-transform group-open:rotate-45">
                        +
                      </span>
                    </summary>
                    <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{f.a}</p>
                  </details>
                ))}
              </div>
            </section>
          </div>

          <section aria-labelledby="formulario">
            <h2 id="formulario" className="mb-3 text-xl font-extrabold tracking-[-0.02em] text-ink">
              {t.contact.formTitle}
            </h2>
            <ContactForm />
          </section>
        </div>
      </main>

      <SiteFooter className="max-md:hidden" />
      <MobileTabBar active="contacto" />
    </>
  );
}
