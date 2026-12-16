import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import ReserveForm from "@/components/events/ReserveForm";
import WaitlistButton from "@/components/events/WaitlistButton";
import Link from "@/components/i18n/Link";
import NavAccount, { NavUserLinks } from "@/components/layout/NavAccount";
import Navbar from "@/components/layout/Navbar";
import SiteFooter from "@/components/layout/SiteFooter";
import { SKIP_TARGET } from "@/components/layout/skipLink";
import { categoryInfo } from "@/lib/eventCategories";
import { getDictionary, intlLocale, type Dictionary, type Locale } from "@/lib/i18n";
import { getPageDictionary } from "@/lib/i18n/page";
import { localizedMetadata, toLocale } from "@/lib/i18n/metadata";
import { formatPrice } from "@/lib/passes";
import { getBuyer, getPublicEvent, type PublicEvent } from "@/lib/services/events";

type Params = PageProps<"/[lang]/eventos/[slug]">["params"];

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug, lang } = await params;
  const locale = toLocale(lang);
  const t = getDictionary(locale);
  const event = await getPublicEvent(slug, locale).catch(() => null);
  if (!event) return { title: t.meta.title(t.meta.eventNotFound) };
  return {
    ...localizedMetadata(locale, `/eventos/${slug}`, event.name),
    description: event.description?.slice(0, 160) ?? `${event.dates} · ${event.venue}${event.city ? `, ${event.city}` : ""}`,
    openGraph: event.image ? { images: [event.image] } : undefined,
  };
}

const STATUS_CLASS: Record<PublicEvent["status"], string> = {
  live: "bg-rose-600 text-white",
  selling: "bg-emerald-700 text-white",
  upcoming: "bg-white text-ink",
  done: "bg-slate-200 text-ink",
};

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] font-extrabold tracking-[0.08em] text-muted">{label}</dt>
      <dd className="mt-0.5 text-[13.5px] font-bold text-ink">{value}</dd>
    </div>
  );
}

/** Columna de reserva: depende de la sesión (login, boletos que ya tiene la cuenta). */
async function ReservePanel({ event, t }: { event: PublicEvent; t: Dictionary }) {
  const closed = event.closedReason && (
    <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-[13px] font-semibold text-muted">
      {t.event.closed[event.closedReason]}
    </p>
  );
  if (!event.onSale && !event.soldOut) return closed;

  const buyer = await getBuyer(event.id);
  const loginHref = `/login?next=${encodeURIComponent(`/eventos/${event.slug}`)}`;

  // Agotado: lista de espera (con sesión) o invitación a entrar para anotarse.
  if (event.soldOut) {
    return (
      <>
        {closed}
        {buyer ? (
          <WaitlistButton eventId={event.id} slug={event.slug} joined={buyer.waitlisted} />
        ) : (
          <Link href={loginHref} className="mt-4 block text-center text-[12.5px] font-bold text-brand hover:underline">
            {t.event.loginForWaitlist}
          </Link>
        )}
      </>
    );
  }

  if (!buyer) {
    return (
      <div className="text-center">
        <p className="text-[13px] text-muted">{t.event.loginToReserveText}</p>
        <div className="mt-4 flex flex-col gap-2">
          <Link
            href={loginHref}
            className="rounded-xl bg-brand py-3 text-[13px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] hover:bg-brand-dark"
          >
            {t.event.loginToReserve}
          </Link>
          <Link href="/registro" className="rounded-xl border border-slate-200 bg-white py-3 text-[13px] font-bold text-ink hover:bg-slate-50">
            {t.event.createAccount}
          </Link>
        </div>
      </div>
    );
  }

  const remaining = Math.min(event.maxPerUser - buyer.owned, event.available);
  if (remaining <= 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center">
        <p className="text-[13px] font-semibold text-muted">{t.event.maxReached(buyer.owned)}</p>
        <Link href="/mis-boletos" className="mt-3 inline-block text-[12.5px] font-bold text-brand hover:underline">
          {t.event.seeMyTickets}
        </Link>
      </div>
    );
  }

  return (
    <>
      {buyer.owned > 0 && <p className="mb-3 rounded-lg bg-brand-surface px-3 py-2 text-[12px] font-semibold text-brand">{t.event.alreadyHave(buyer.owned)}</p>}
      <ReserveForm
        eventId={event.id}
        slug={event.slug}
        passes={event.passes}
        remaining={remaining}
        buyer={buyer}
        userCancellable={event.userCancellable}
      />
    </>
  );
}

async function EventContent({ params, locale, t }: { params: Params; locale: Locale; t: Dictionary }) {
  await connection();
  const { slug } = await params;
  const event = await getPublicEvent(slug, locale);
  if (!event) notFound();

  const category = event.category ? categoryInfo(event.category) : null;
  const fromPrice = event.passes.length ? Math.min(...event.passes.map((p) => p.price)) : null;
  const pctTaken = event.capacity > 0 ? Math.round(((event.capacity - event.available) / event.capacity) * 100) : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
      <div>
        <div className="relative aspect-[16/9] overflow-hidden rounded-2xl bg-ink shadow-[0_10px_30px_-12px_rgba(15,23,42,0.25)]" style={{ background: event.background }}>
          {event.image && (
            // Decorativa: el nombre del evento ya está en el título justo debajo.
            <Image src={event.image} alt="" fill priority sizes="(min-width: 1024px) 60vw, 100vw" className="object-cover" />
          )}
          <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[11px] font-extrabold shadow ${STATUS_CLASS[event.status]}`}>
            {t.event.status[event.status]}
          </span>
        </div>

        <h1 className="mt-5 text-[clamp(24px,3.5vw,38px)] font-extrabold leading-tight tracking-[-0.02em] text-ink">{event.name}</h1>
        <p className="mt-1 text-[13px] text-muted">
          <span aria-hidden="true">📍 </span>
          {event.venue}
          {event.city ? `, ${event.city}` : ""}
        </p>

        <dl className="mt-5 grid grid-cols-2 gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-4">
          <Fact label={t.event.date} value={event.schedule ? `${event.dates} · ${event.schedule}` : event.dates} />
          <Fact label={t.event.category} value={category ? `${category.icon} ${t.categories[category.value]}` : (event.genre ?? "—")} />
          <Fact label={t.event.from} value={fromPrice === null ? "—" : formatPrice(fromPrice, locale)} />
          <Fact
            label={t.event.available}
            value={event.available > 0 ? t.event.places(event.available.toLocaleString(intlLocale(locale))) : t.event.soldOut}
          />
        </dl>

        {event.description && (
          <section aria-labelledby="sobre-el-evento" className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 id="sobre-el-evento" className="text-[15px] font-extrabold text-ink">
              {t.event.about}
            </h2>
            <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-muted">{event.description}</p>
          </section>
        )}
      </div>

      <aside aria-labelledby="reserva" className="lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_10px_30px_-12px_rgba(15,23,42,0.15)]">
          <div className="mb-4 flex items-center justify-between">
            <h2 id="reserva" className="text-[16px] font-extrabold text-ink">
              {t.event.reserveTitle}
            </h2>
            <span className="text-[11px] font-semibold text-muted">{t.event.sold(pctTaken)}</span>
          </div>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pctTaken}
            aria-label={t.event.soldBar(pctTaken)}
            className="mb-4 h-1.5 overflow-hidden rounded-full bg-slate-100"
          >
            <div className={`h-full rounded-full ${pctTaken >= 90 ? "bg-rose-500" : "bg-brand"}`} style={{ width: `${pctTaken}%` }} />
          </div>
          <ReservePanel event={event} t={t} />
        </div>
      </aside>
    </div>
  );
}

function EventFallback({ label }: { label: string }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_400px]" aria-busy="true" aria-label={label}>
      <div className="aspect-[16/9] animate-pulse rounded-2xl bg-slate-200" />
      <div className="h-[420px] animate-pulse rounded-2xl bg-slate-200" />
    </div>
  );
}

export default async function EventoPage({ params }: PageProps<"/[lang]/eventos/[slug]">) {
  const { locale, t } = await getPageDictionary();
  return (
    <>
      <Navbar active="explorar" userLinks={<NavUserLinks />} account={<NavAccount />} />
      <main id={SKIP_TARGET} className="flex-1 bg-slate-50 pb-16">
        <div className="mx-auto max-w-[1320px] px-4 pt-5 md:px-7 md:pt-8">
          <Link href="/" className="mb-4 inline-block text-[12.5px] font-bold text-brand hover:underline">
            {t.event.back}
          </Link>
          <Suspense fallback={<EventFallback label={t.event.loading} />}>
            <EventContent params={params} locale={locale} t={t} />
          </Suspense>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
