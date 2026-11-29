import { festivals } from "@/components/catalog/festivals";
import { createClient } from "@/lib/supabase/server";
import type { EventCategory, EventInput, EventItem, EventStatus } from "@/lib/types";

/** Catálogo público de la portada (aún con datos de ejemplo: las imágenes no están en la base). */
export function getCatalogFestivals() {
  return festivals;
}

const MONTHS_SHORT = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
const MONTHS_LONG = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

type EventRow = {
  id: string;
  slug: string;
  name: string;
  venue: string;
  genre: string | null;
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
function formatRange(startIso: string, endIso: string): string {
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
    status: row.status,
    reserved,
    max: row.capacity,
    image: row.image_url ?? undefined,
  };
}

/** Eventos del panel de administración, con su aforo reservado. Los finalizados van al final. */
export async function getAdminEvents(): Promise<EventItem[]> {
  const supabase = await createClient();

  const [events, stats] = await Promise.all([
    supabase.from("events").select("id, slug, name, venue, genre, status, starts_on, ends_on, capacity, image_url").order("starts_on"),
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
    city: data.city ?? "",
    genre: data.genre ?? "",
    category: (data.category as EventCategory | null) ?? "",
    status: data.status as EventStatus,
    startsOn: data.starts_on,
    endsOn: data.ends_on,
    capacity: data.capacity,
    imageUrl: data.image_url,
  };
}
