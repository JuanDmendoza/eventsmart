import "server-only";

import { cache } from "react";
import { getSessionUser, requireRole } from "@/lib/auth";
import { fallbackBackground, type Festival, type TagTone } from "@/components/catalog/festivals";
import { canonicalCity } from "@/lib/colombiaCities";
import { monthLong, monthShort, pad2, parseDay } from "@/lib/dates";
import { isEventCategory } from "@/lib/eventCategories";
import { eventOver } from "@/lib/services/ticketRules";
import { createClient } from "@/lib/supabase/server";
import { getDictionary, type Locale } from "@/lib/i18n";
import type { EventCategory, EventInput, EventItem, EventStatus, PassOffer, PublicPass } from "@/lib/types";


type EventRow = {
  id: string;
  slug: string;
  name: string;
  venue: string;
  genre: string | null;
  category: string | null;
  status: EventStatus;
  starts_on: string; // "YYYY-MM-DD"
  ends_on: string;
  capacity: number;
  image_url: string | null;
};

type StatsRow = { event_id: string; reserved: number };

/**
 * "24 - 26 Octubre, 2026" · "15 Enero, 2026" · "30 Oct - 02 Nov, 2026"
 * En inglés: "October 24 - 26, 2026" · "January 15, 2026" · "Oct 30 - Nov 02, 2026".
 */
export function formatRange(startIso: string, endIso: string, locale: Locale = "es"): string {
  const s = parseDay(startIso);
  const e = parseDay(endIso);
  if (locale === "en") {
    if (startIso === endIso) return `${monthLong(s.m, "en")} ${pad2(s.d)}, ${s.y}`;
    if (s.y === e.y && s.m === e.m) return `${monthLong(s.m, "en")} ${pad2(s.d)} - ${pad2(e.d)}, ${s.y}`;
    return `${monthShort(s.m, "en")} ${pad2(s.d)} - ${monthShort(e.m, "en")} ${pad2(e.d)}, ${e.y}`;
  }
  if (startIso === endIso) return `${pad2(s.d)} ${monthLong(s.m)}, ${s.y}`;
  if (s.y === e.y && s.m === e.m) return `${pad2(s.d)} - ${pad2(e.d)} ${monthLong(s.m)}, ${s.y}`;
  return `${pad2(s.d)} ${monthShort(s.m)} - ${pad2(e.d)} ${monthShort(e.m)}, ${e.y}`;
}

/** "20:00:00" → "8:00 p. m." / "8:00 PM" (hora de Colombia, como la guarda la base). null si no hay hora. */
export function formatTime(time: string | null | undefined, locale: Locale = "es"): string | null {
  const m = /^(\d{2}):(\d{2})/.exec(time ?? "");
  if (!m) return null;
  const h = Number(m[1]);
  const f = getDictionary(locale).format;
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? f.am : f.pm}`;
}

/** "8:00 p. m. – 2:00 a. m." · "Desde las 8:00 p. m." · null si el evento no tiene hora. */
export function formatSchedule(start: string | null | undefined, end: string | null | undefined, locale: Locale = "es"): string | null {
  const s = formatTime(start, locale);
  const e = formatTime(end, locale);
  if (!s) return null;
  return e ? `${s} – ${e}` : getDictionary(locale).format.since(s);
}

/** Fechas y hora juntas: "24 - 26 Octubre, 2026 · 8:00 p. m. – 2:00 a. m.". */
export function formatWhen(startsOn: string, endsOn: string, start?: string | null, end?: string | null, locale: Locale = "es"): string {
  const schedule = formatSchedule(start, end, locale);
  return schedule ? `${formatRange(startsOn, endsOn, locale)} · ${schedule}` : formatRange(startsOn, endsOn, locale);
}

/** "20:00:00" → "20:00" para un <input type="time">; "" si no hay hora. */
const timeInput = (time: string | null | undefined) => (time ?? "").slice(0, 5);

function toEventItem(row: EventRow, reserved: number): EventItem {
  const s = parseDay(row.starts_on);
  return {
    id: row.slug,
    name: row.name,
    day: pad2(s.d),
    month: monthShort(s.m).toUpperCase(),
    dates: formatRange(row.starts_on, row.ends_on),
    venue: row.venue,
    genre: row.genre ?? undefined,
    category: isEventCategory(row.category ?? "") ? (row.category as EventCategory) : undefined,
    status: row.status,
    reserved,
    max: row.capacity,
    // Solo URLs de Cloudinary (las únicas que acepta next/image); una URL antigua o ajena se ignora en vez de romper la página.
    image: row.image_url?.startsWith("https://res.cloudinary.com/") ? row.image_url : undefined,
  };
}

/** Eventos del panel de administración, con su aforo reservado. Los finalizados van al final. */
export async function getAdminEvents(): Promise<EventItem[]> {
  await requireRole("admin");
  const supabase = await createClient();

  const [events, stats] = await Promise.all([
    supabase.from("events").select("id, slug, name, venue, genre, category, status, starts_on, ends_on, capacity, image_url").order("starts_on"),
    supabase.from("event_stats").select("event_id, reserved"),
  ]);

  if (events.error) throw new Error(`No se pudieron cargar los eventos: ${events.error.message}`);
  if (stats.error) throw new Error(`No se pudo cargar el aforo: ${stats.error.message}`);

  const reserved = new Map((stats.data as StatsRow[]).map((r) => [r.event_id, Number(r.reserved)]));

  return (events.data as EventRow[])
    .map((row) => ({ item: toEventItem(row, reserved.get(row.id) ?? 0), done: row.status === "done" }))
    .sort((a, b) => Number(a.done) - Number(b.done))
    .map((x) => x.item);
}

/** Un evento con todos sus campos editables, o null si no existe. */
export async function getEventForEdit(slug: string): Promise<EventInput | null> {
  await requireRole("admin");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .select(
      "id, slug, name, venue, city, genre, category, status, starts_on, ends_on, start_time, end_time, capacity, image_url, description, max_per_user, user_cancellable, passes:event_passes(pass, price, zone, capacity, position)",
    )
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(`No se pudo cargar el evento: ${error.message}`);
  if (!data) return null;

  return {
    id: data.id,
    slug: data.slug,
    name: data.name,
    venue: data.venue,
    city: canonicalCity(data.city) ?? data.city ?? "",
    genre: data.genre ?? "",
    category: data.category && isEventCategory(data.category) ? data.category : "",
    status: data.status as EventStatus,
    startsOn: data.starts_on,
    endsOn: data.ends_on,
    startTime: timeInput(data.start_time),
    endTime: timeInput(data.end_time),
    capacity: data.capacity,
    imageUrl: data.image_url,
    description: data.description ?? "",
    maxPerUser: data.max_per_user,
    userCancellable: data.user_cancellable,
    passes: sortPasses(data.passes as PassRow[]),
  };
}

type PassRow = PassOffer & { position: number };

/** En el orden que eligió el admin (position) y, si empatan, del más barato al más caro. */
const sortPasses = (passes: PassRow[]): PassOffer[] =>
  [...passes]
    .sort((a, b) => a.position - b.position || a.price - b.price)
    .map(({ pass, price, zone, capacity }) => ({ pass, price, zone, capacity }));

/** Alturas del masonry: se reparten en ciclo para que la cuadrícula no quede uniforme. */
const CARD_HEIGHTS = [300, 230, 220, 180, 330, 260, 290, 240];

const STATUS_TONE: Record<EventStatus, TagTone> = { live: "red", selling: "green", upcoming: "white", done: "white" };

/**
 * Catálogo público de la portada: los eventos reales que aún no finalizaron, por fecha.
 * Memoizado por request: el preloader y el catálogo comparten una sola consulta.
 */
export const getCatalogEvents = cache(async (locale: Locale = "es"): Promise<Festival[]> => {
  const supabase = await createClient();

  const [events, stats] = await Promise.all([
    supabase
      .from("events")
      .select("id, slug, name, venue, city, category, status, starts_on, capacity, image_url")
      .neq("status", "done")
      .order("starts_on"),
    supabase.from("event_stats").select("event_id, reserved"),
  ]);

  if (events.error) throw new Error(`No se pudo cargar el catálogo: ${events.error.message}`);
  const reserved = new Map(((stats.data ?? []) as StatsRow[]).map((r) => [r.event_id, Number(r.reserved)]));

  return (events.data as (EventRow & { city: string | null })[]).map((row, i) => {
    const s = parseDay(row.starts_on);
    const category = isEventCategory(row.category ?? "") ? (row.category as EventCategory) : null;
    const pct = row.capacity > 0 ? ((reserved.get(row.id) ?? 0) / row.capacity) * 100 : 0;
    // La etiqueta se traduce en el catálogo (t.catalog.tags); aquí solo va cuál es.
    const status = pct >= 90 && row.status !== "live" ? { tag: "lastSeats" as const, tone: "red" as TagTone } : { tag: row.status, tone: STATUS_TONE[row.status] };
    return {
      id: row.slug,
      name: row.name,
      // Normaliza también los eventos guardados antes de que existiera el catálogo de ciudades.
      city: canonicalCity(row.city) ?? (row.city?.trim() || null),
      venue: row.venue,
      date: locale === "en" ? `${monthShort(s.m, "en").toUpperCase()} ${pad2(s.d)}` : `${pad2(s.d)} ${monthShort(s.m).toUpperCase()}`,
      startsOn: row.starts_on,
      status: row.status,
      occupancy: Math.min(100, pct),
      ...status,
      category,
      height: CARD_HEIGHTS[i % CARD_HEIGHTS.length],
      image: row.image_url?.startsWith("https://res.cloudinary.com/") ? row.image_url : null,
      background: fallbackBackground(category),
    };
  });
});

// ---------- Ficha pública del evento ----------

export type PublicEvent = {
  id: string;
  slug: string;
  name: string;
  venue: string;
  city: string | null;
  genre: string | null;
  category: EventCategory | null;
  status: EventStatus;
  /** "24 - 26 Octubre, 2026" (en el idioma pedido) */
  dates: string;
  /** "8:00 p. m. – 2:00 a. m.", o null si el evento no tiene hora. */
  schedule: string | null;
  startsOn: string;
  description: string | null;
  image: string | null;
  background: string;
  capacity: number;
  /** Lugares libres (aforo − boletos vigentes). */
  available: number;
  maxPerUser: number;
  userCancellable: boolean;
  passes: PublicPass[];
  /** Si hay boletos a la venta ahora (mismas reglas que public.reserve_tickets). */
  onSale: boolean;
  /** Por qué no se puede reservar (se traduce con t.event.closed), para mostrarlo en lugar del formulario. */
  closedReason: ClosedReason | null;
  /** Agotado (en venta pero sin lugares): se ofrece la lista de espera. */
  soldOut: boolean;
};

/** Datos de quien mira la ficha, para prellenar la reserva. null si no hay sesión. */
export type Buyer = { name: string; doc: string | null; owned: number; waitlisted: boolean };

export type ClosedReason = keyof ReturnType<typeof getDictionary>["event"]["closed"];

/** Evento por su slug con sus pases y el aforo disponible, o null si no existe. Fechas y horas en `locale`. */
export async function getPublicEvent(slug: string, locale: Locale = "es"): Promise<PublicEvent | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .select(
      "id, slug, name, venue, city, genre, category, status, starts_on, ends_on, start_time, end_time, capacity, image_url, description, max_per_user, user_cancellable, validation_paused, passes:event_passes(pass, price, zone, capacity, position)",
    )
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(`No se pudo cargar el evento: ${error.message}`);
  if (!data) return null;

  const [{ data: stats }, { data: passStats }] = await Promise.all([
    supabase.from("event_stats").select("reserved").eq("event_id", data.id).maybeSingle(),
    supabase.from("event_pass_stats").select("pass, reserved").eq("event_id", data.id),
  ]);
  const available = Math.max(0, data.capacity - Number(stats?.reserved ?? 0));
  const reservedByPass = new Map(((passStats ?? []) as { pass: string; reserved: number }[]).map((r) => [r.pass, Number(r.reserved)]));
  // Lo que queda de cada pase: su propio aforo (si tiene) sin pasar el aforo libre del evento.
  const passes: PublicPass[] = sortPasses(data.passes as PassRow[]).map((p) => ({
    ...p,
    left: p.capacity === null ? null : Math.min(available, Math.max(0, p.capacity - (reservedByPass.get(p.pass) ?? 0))),
  }));
  const category = isEventCategory(data.category ?? "") ? (data.category as EventCategory) : null;

  let closedReason: ClosedReason | null = null;
  let soldOut = false;
  if (data.status === "done" || eventOver(data)) closedReason = "done";
  else if (data.status === "upcoming") closedReason = "upcoming";
  else if (data.validation_paused) closedReason = "paused";
  else if (passes.length === 0) closedReason = "noPasses";
  else if (available === 0 || passes.every((p) => p.left === 0)) {
    closedReason = "soldOut";
    soldOut = true;
  }

  return {
    id: data.id,
    slug: data.slug,
    name: data.name,
    venue: data.venue,
    city: canonicalCity(data.city) ?? (data.city?.trim() || null),
    genre: data.genre,
    category,
    status: data.status as EventStatus,
    dates: formatRange(data.starts_on, data.ends_on, locale),
    schedule: formatSchedule(data.start_time, data.end_time, locale),
    startsOn: data.starts_on,
    description: data.description,
    image: data.image_url?.startsWith("https://res.cloudinary.com/") ? data.image_url : null,
    background: fallbackBackground(category),
    capacity: data.capacity,
    available,
    maxPerUser: data.max_per_user,
    userCancellable: data.user_cancellable,
    passes,
    onSale: closedReason === null,
    closedReason,
    soldOut,
  };
}

/** Quien está en sesión y cuántos boletos vigentes tiene ya para el evento. */
export async function getBuyer(eventId: string): Promise<Buyer | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const supabase = await createClient();
  const [profile, owned, waitlist] = await Promise.all([
    supabase.from("profiles").select("full_name, dni").eq("id", user.id).single(),
    supabase.from("tickets").select("id", { count: "exact", head: true }).eq("event_id", eventId).eq("owner_id", user.id).neq("status", "Cancelado"),
    supabase.from("waitlist").select("event_id", { count: "exact", head: true }).eq("event_id", eventId).eq("user_id", user.id),
  ]);
  return {
    name: profile.data?.full_name ?? user.name,
    doc: profile.data?.dni ?? null,
    owned: owned.count ?? 0,
    waitlisted: (waitlist.count ?? 0) > 0,
  };
}
