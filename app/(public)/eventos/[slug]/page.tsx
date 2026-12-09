import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import ReserveForm from "@/components/events/ReserveForm";
import WaitlistButton from "@/components/events/WaitlistButton";
import NavAccount, { NavUserLinks } from "@/components/layout/NavAccount";
import Navbar from "@/components/layout/Navbar";
import SiteFooter from "@/components/layout/SiteFooter";
import { categoryInfo } from "@/lib/eventCategories";
import { formatPrice } from "@/lib/passes";
import { getBuyer, getPublicEvent, type PublicEvent } from "@/lib/services/events";

type Params = PageProps<"/eventos/[slug]">["params"];

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const event = await getPublicEvent(slug).catch(() => null);
  if (!event) return { title: "Evento no encontrado · EventSmart" };
  return {
    title: `${event.name} · EventSmart`,
    description: event.description?.slice(0, 160) ?? `${event.dates} · ${event.venue}${event.city ? `, ${event.city}` : ""}`,
    openGraph: event.image ? { images: [event.image] } : undefined,
  };
}

const STATUS_LABEL: Record<PublicEvent["status"], { text: string; cls: string }> = {
  live: { text: "En curso", cls: "bg-rose-500 text-white" },
  selling: { text: "En venta", cls: "bg-emerald-500 text-white" },
  upcoming: { text: "Próximamente", cls: "bg-white text-ink" },
  done: { text: "Finalizado", cls: "bg-slate-200 text-ink" },
};

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-extrabold tracking-[0.08em] text-faint">{label}</p>
      <p className="mt-0.5 text-[13.5px] font-bold text-ink">{value}</p>
    </div>
  );
}

/** Columna de reserva: depende de la sesión (login, boletos que ya tiene la cuenta). */
async function ReservePanel({ event }: { event: PublicEvent }) {
  const closed = (
    <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-[13px] font-semibold text-muted">{event.closedReason}</p>
  );
  if (!event.onSale && !event.soldOut) return closed;

  const buyer = await getBuyer(event.id);

  // Agotado: lista de espera (con sesión) o invitación a entrar para anotarse.
  if (event.soldOut) {
    return (
      <>
        {closed}
        {buyer ? (
          <WaitlistButton eventId={event.id} slug={event.slug} joined={buyer.waitlisted} />
        ) : (
          <Link
            href={`/login?next=${encodeURIComponent(`/eventos/${event.slug}`)}`}
            className="mt-4 block text-center text-[12.5px] font-bold text-brand hover:underline"
          >
            Inicia sesión para anotarte en la lista de espera
          </Link>
        )}
      </>
    );
  }

  if (!buyer) {
    return (
      <div className="text-center">
        <p className="text-[13px] text-muted">Inicia sesión para reservar tus boletos. Aparecerán en Mis Boletos con su código QR.</p>
        <div className="mt-4 flex flex-col gap-2">
          <Link
            href={`/login?next=${encodeURIComponent(`/eventos/${event.slug}`)}`}
            className="rounded-xl bg-brand py-3 text-[13px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] hover:bg-brand-dark"
          >
            Iniciar sesión para reservar
          </Link>
          <Link href="/registro" className="rounded-xl border border-slate-200 bg-white py-3 text-[13px] font-bold text-ink hover:bg-slate-50">
            Crear cuenta
          </Link>
        </div>
      </div>
    );
  }

  const remaining = Math.min(event.maxPerUser - buyer.owned, event.available);
  if (remaining <= 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center">
        <p className="text-[13px] font-semibold text-muted">
          Ya tienes {buyer.owned} boleto(s) para este evento, el máximo por cuenta.
        </p>
        <Link href="/mis-boletos" className="mt-3 inline-block text-[12.5px] font-bold text-brand hover:underline">
          Ver mis boletos
        </Link>
      </div>
    );
  }

  return (
    <>
      {buyer.owned > 0 && (
        <p className="mb-3 rounded-lg bg-brand-surface px-3 py-2 text-[12px] font-semibold text-brand">
          Ya tienes {buyer.owned} boleto(s) para este evento.
        </p>
      )}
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

async function EventContent({ params }: { params: Params }) {
  await connection();
  const { slug } = await params;
  const event = await getPublicEvent(slug);
  if (!event) notFound();

  const status = STATUS_LABEL[event.status];
  const category = event.category ? categoryInfo(event.category) : null;
  const fromPrice = event.passes.length ? Math.min(...event.passes.map((p) => p.price)) : null;
  const pctTaken = event.capacity > 0 ? Math.round(((event.capacity - event.available) / event.capacity) * 100) : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
      <div>
        <div className="relative aspect-[16/9] overflow-hidden rounded-2xl bg-ink shadow-[0_10px_30px_-12px_rgba(15,23,42,0.25)]" style={{ background: event.background }}>
          {event.image && (
            <Image src={event.image} alt={`Imagen de ${event.name}`} fill priority sizes="(min-width: 1024px) 60vw, 100vw" className="object-cover" />
          )}
          <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[11px] font-extrabold shadow ${status.cls}`}>{status.text}</span>
        </div>

        <h1 className="mt-5 text-[clamp(24px,3.5vw,38px)] font-extrabold leading-tight tracking-[-0.02em] text-ink">{event.name}</h1>
        <p className="mt-1 text-[13px] text-muted">
          📍 {event.venue}
          {event.city ? `, ${event.city}` : ""}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-4">
          <Fact label="FECHA" value={event.schedule ? `${event.dates} · ${event.schedule}` : event.dates} />
          <Fact label="CATEGORÍA" value={category ? `${category.icon} ${category.label}` : event.genre ?? "—"} />
          <Fact label="DESDE" value={fromPrice === null ? "—" : formatPrice(fromPrice)} />
          <Fact label="DISPONIBLES" value={event.available > 0 ? `${event.available.toLocaleString("es-CO")} lugares` : "Agotado"} />
        </div>

        {event.description && (
          <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-[15px] font-extrabold text-ink">Sobre el evento</h2>
            <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-muted">{event.description}</p>
          </section>
        )}
      </div>

      <aside className="lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_10px_30px_-12px_rgba(15,23,42,0.15)]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[16px] font-extrabold text-ink">Reserva tus boletos</h2>
            <span className="text-[11px] font-semibold text-faint">{pctTaken}% vendido</span>
          </div>
          <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className={`h-full rounded-full ${pctTaken >= 90 ? "bg-rose-500" : "bg-brand"}`} style={{ width: `${pctTaken}%` }} />
          </div>
          <ReservePanel event={event} />
        </div>
      </aside>
    </div>
  );
}

function EventFallback() {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_400px]" aria-busy="true" aria-label="Cargando evento">
      <div className="aspect-[16/9] animate-pulse rounded-2xl bg-slate-200" />
      <div className="h-[420px] animate-pulse rounded-2xl bg-slate-200" />
    </div>
  );
}

export default function EventoPage({ params }: PageProps<"/eventos/[slug]">) {
  return (
    <>
      <Navbar active="explorar" userLinks={<NavUserLinks />} account={<NavAccount />} />
      <main className="flex-1 bg-slate-50 pb-16">
        <div className="mx-auto max-w-[1320px] px-4 pt-5 md:px-7 md:pt-8">
          <Link href="/" className="mb-4 inline-block text-[12.5px] font-bold text-brand hover:underline">
            ← Volver a la cartelera
          </Link>
          <Suspense fallback={<EventFallback />}>
            <EventContent params={params} />
          </Suspense>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
