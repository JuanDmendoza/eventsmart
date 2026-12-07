import "server-only";

import { cache } from "react";
import { requireRole } from "@/lib/auth";
import { fallbackBackground, type Festival, type TagTone } from "@/components/catalog/festivals";
import { canonicalCity } from "@/lib/colombiaCities";
import { isEventCategory } from "@/lib/eventCategories";
import { createClient } from "@/lib/supabase/server";
import type { EventCategory, EventInput, EventItem, EventStatus } from "@/lib/types";

const MONTHS_SHORT = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
const MONTHS_LONG = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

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

/** Se separa a mano (no con `new Date`) para que la zona horaria no corra el día. */
const parseDay = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m: m - 1, d };
};

const dd = (n: number) => String(n).padStart(2, "0");

/** "24 - 26 Octubre, 2026" · "15 Enero, 2026" · "30 Oct - 02 Nov, 2026" */
export function formatRange(startIso: string, endIso: string): string {
  const s = parseDay(startIso);
  const e = parseDay(endIso);
  if (startIso === endIso) return `${dd(s.d)} ${MONTHS_LONG[s.m]}, ${s.y}`;
  if (s.y === e.y && s.m === e.m) return `${dd(s.d)} - ${dd(e.d)} ${MONTHS_LONG[s.m]}, ${s.y}`;
  return `${dd(s.d)} ${MONTHS_LONG[s.m].slice(0, 3)} - ${dd(e.d)} ${MONTHS_LONG[e.m].slice(0, 3)}, ${e.y}`;
}

function toEventItem(row: EventRow, reserved: number): EventItem {
  const s = parseDay(row.starts_on);
  return {
    id: row.slug,
    name: row.name,
    day: dd(s.d),
    month: MONTHS_SHORT[s.m],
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
    .select("id, slug, name, venue, city, genre, category, status, starts_on, ends_on, capacity, image_url")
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
    capacity: data.capacity,
    imageUrl: data.image_url,
  };
}

/** Alturas del masonry: se reparten en ciclo para que la cuadrícula no quede uniforme. */
const CARD_HEIGHTS = [300, 230, 220, 180, 330, 260, 290, 240];

const STATUS_TAG: Record<EventStatus, { tag: string; tone: TagTone }> = {
  live: { tag: "En curso", tone: "red" },
  selling: { tag: "En venta", tone: "green" },
  upcoming: { tag: "Próximamente", tone: "white" },
  done: { tag: "Finalizado", tone: "white" },
};

/**
 * Catálogo público de la portada: los eventos reales que aún no finalizaron, por fecha.
 * Memoizado por request: el preloader y el catálogo comparten una sola consulta.
 */
export const getCatalogEvents = cache(async (): Promise<Festival[]> => {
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
    const status = pct >= 90 && row.status !== "live" ? { tag: "Últimos lugares", tone: "red" as TagTone } : STATUS_TAG[row.status];
    return {
      id: row.slug,
      name: row.name,
      // Normaliza también los eventos guardados antes de que existiera el catálogo de ciudades.
      city: canonicalCity(row.city) ?? (row.city?.trim() || null),
      venue: row.venue,
      date: `${dd(s.d)} ${MONTHS_SHORT[s.m]}`,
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
