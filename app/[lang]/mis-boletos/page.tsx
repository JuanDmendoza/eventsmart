import { Suspense } from "react";
import Link from "@/components/i18n/Link";
import NavAccount, { NavUserLinks } from "@/components/layout/NavAccount";
import Navbar from "@/components/layout/Navbar";
import SiteFooter from "@/components/layout/SiteFooter";
import { SKIP_TARGET } from "@/components/layout/skipLink";
import CancelTicketButton from "@/components/tickets/CancelTicketButton";
import TransferTicketButton from "@/components/tickets/TransferTicketButton";
import { CapacityCard, CapacityGlass } from "@/components/tickets/CapacityCard";
import MobileTabBar from "@/components/tickets/MobileTabBar";
import TicketCard, { CalendarIcon, DownloadIcon, ticketFile } from "@/components/tickets/TicketCard";
import TicketTabs from "@/components/tickets/TicketTabs";
import type { Dictionary, Locale } from "@/lib/i18n";
import { getPageDictionary } from "@/lib/i18n/page";
import { metadataFor } from "@/lib/i18n/metadata";
import { daysUntil, getMyTickets } from "@/lib/services/tickets";
import type { MyTicket } from "@/lib/types";

export const generateMetadata = metadataFor("/mis-boletos", (t) => t.meta.myTickets);

/** "Evento en curso" · "Comienza hoy" · "Comienza mañana" · "Comienza en 5 días" */
function whenText(t: MyTicket, d: Dictionary) {
  if (t.event.status === "live") return d.tickets.when.live;
  const days = daysUntil(t.event.startsOn);
  if (days < 0) return d.tickets.when.live;
  if (days === 0) return d.tickets.when.today;
  if (days === 1) return d.tickets.when.tomorrow;
  return d.tickets.when.inDays(days);
}

async function MisBoletos({ locale, t }: { locale: Locale; t: Dictionary }) {
  const { user, active, past, featured, capacity } = await getMyTickets(locale);
  const firstName = user.name.split(/\s+/)[0];
  const when = featured ? whenText(featured, t) : "";
  const gate = featured?.gate ? t.tickets.gateReady(featured.gate) : null;

  return (
    <>
      <Navbar active="boletos" userLinks={<NavUserLinks active />} account={<NavAccount />} />

      {/* Hero de bienvenida (escritorio) */}
      <section className="relative overflow-hidden bg-linear-to-r from-brand via-blue-600 to-sky-700 max-md:hidden">
        <div aria-hidden="true" className="pointer-events-none absolute -left-20 top-0 size-[360px] rounded-full bg-white/10 blur-3xl" />
        <div className="relative mx-auto flex max-w-[1320px] items-center justify-between gap-8 px-7 py-9">
          <div className="text-white">
            <h1 className="text-[34px] font-extrabold tracking-[-0.02em]">
              {t.tickets.hello}{" "}
              <span className="inline-block align-[-3px] font-script text-[1.35em] font-normal tracking-normal">{firstName}</span>
            </h1>
            <p className="mt-1 max-w-[460px] text-[13.5px] leading-relaxed text-white/90">
              {featured ? (
                <>
                  <strong>{featured.event.name}</strong>:{" "}
                  <strong className="underline decoration-white/50 underline-offset-2">{when.toLowerCase()}</strong>.{" "}
                  {gate ? (
                    <>
                      {gate.before} <span className="rounded bg-white/20 px-1.5 py-0.5 font-bold">{gate.gate}</span> {gate.after}
                    </>
                  ) : (
                    t.tickets.ready
                  )}
                </>
              ) : (
                t.tickets.noUpcoming
              )}
            </p>
          </div>
          {featured && capacity && <CapacityGlass capacity={capacity} gate={featured.gate} />}
        </div>
      </section>

      <main id={SKIP_TARGET} className="flex-1 bg-slate-50 pb-24 md:pb-14">
        <div className="mx-auto max-w-[1320px] px-4 pt-4 md:px-7 md:pt-8">
          {/* En teléfono no hay hero: el título de la página queda para los lectores de pantalla. */}
          <h1 className="sr-only md:hidden">{t.meta.myTickets}</h1>
          {featured ? (
            <>
              <div className="mb-4 flex items-end justify-between max-md:hidden">
                <h2 className="text-2xl font-extrabold tracking-[-0.02em] text-ink">
                  {t.tickets.detailLead}{" "}
                  <span className="inline-block align-[-3px] font-script text-[1.4em] font-normal tracking-normal text-brand">{t.tickets.detailAccent}</span>
                </h2>
                <span className="text-[11.5px] font-semibold text-muted">{t.tickets.countOf(active.length)}</span>
              </div>

              <TicketCard ticket={featured} when={when} />

              {/* Acciones + aforo (teléfono) */}
              <div className="mt-4 space-y-2.5 md:hidden">
                <a
                  href={ticketFile(locale, featured.code, "boleto.pdf")}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-ink py-3.5 text-[13px] font-bold text-white transition-colors active:bg-slate-800"
                >
                  <DownloadIcon /> {t.tickets.downloadPdf}
                </a>
                <a
                  href={ticketFile(locale, featured.code, "calendario.ics")}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-3 text-[13px] font-semibold text-ink transition-colors active:bg-slate-50"
                >
                  <CalendarIcon /> {t.tickets.addCalendar}
                </a>
                {(featured.transferable || featured.cancellable) && (
                  <div className="flex justify-center gap-4 text-center">
                    {featured.transferable && <TransferTicketButton code={featured.code} className="py-2 text-[12.5px]" />}
                    {featured.cancellable && <CancelTicketButton code={featured.code} className="py-2 text-[12.5px]" />}
                  </div>
                )}
                {capacity && (
                  <div className="pt-2">
                    <CapacityCard capacity={capacity} gate={featured.gate} />
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <h2 className="text-[16px] font-extrabold text-ink">{t.tickets.noActiveTitle}</h2>
              <p className="mt-1 text-[12.5px] text-muted">{t.tickets.noActiveText}</p>
              <Link
                href="/"
                className="mt-5 inline-block rounded-lg bg-brand px-4 py-2.5 text-[12.5px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] hover:bg-brand-dark"
              >
                {t.tickets.explore}
              </Link>
            </div>
          )}

          <div className="mt-8 max-md:hidden">
            <TicketTabs active={active} past={past} />
          </div>
        </div>
      </main>

      <SiteFooter className="max-md:hidden" />
      <MobileTabBar active="boletos" badge={active.length} />
    </>
  );
}

function MisBoletosSkeleton({ t }: { t: Dictionary }) {
  return (
    <>
      <Navbar active="boletos" userLinks={<NavUserLinks active />} account={<NavAccount />} />
      <main className="flex-1 bg-slate-50 pb-24 md:pb-14" aria-busy="true" aria-label={t.tickets.loading}>
        <div className="mx-auto max-w-[1320px] space-y-4 px-4 pt-4 md:px-7 md:pt-8">
          <div className="h-8 w-64 animate-pulse rounded-lg bg-slate-200 max-md:hidden" />
          <div className="h-[360px] animate-pulse rounded-2xl bg-slate-200" />
        </div>
      </main>
      <MobileTabBar active="boletos" />
    </>
  );
}

export default async function MisBoletosPage() {
  const { locale, t } = await getPageDictionary();
  return (
    <Suspense fallback={<MisBoletosSkeleton t={t} />}>
      <MisBoletos locale={locale} t={t} />
    </Suspense>
  );
}
