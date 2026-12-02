/* =========================================================
   Tipos y apariencia del catálogo público.
   Los eventos salen de la base (ver getCatalogEvents en
   lib/services/events.ts); aquí solo quedan los filtros y los
   fondos de respaldo para los eventos que no tienen imagen.
   ========================================================= */

import type { EventCategory, EventStatus } from "@/lib/types";

export type Category = EventCategory;

/** Un filtro es una categoría puntual o "deportes", que agrupa todas las disciplinas deportivas. */
export type CatalogFilter = "todos" | "electronica" | "indie" | "cultural" | "urbano" | "deportes";

export type TagTone = "white" | "red" | "green" | "gold";

export type Festival = {
  id: string;
  name: string;
  /** Ciudad del evento; null si el admin no la indicó. */
  city: string | null;
  venue: string;
  date: string;
  /** Fecha de inicio "YYYY-MM-DD" (se ordena como texto). */
  startsOn: string;
  status: EventStatus;
  /** Porcentaje del aforo reservado (0–100). */
  occupancy: number;
  tag: string;
  tone: TagTone;
  category: Category | null;
  /** Alto en px en escritorio; en teléfono se escala (ver Catalog). */
  height: number;
  /** Imagen de Cloudinary; si el evento no tiene, se usa `background`. */
  image: string | null;
  background: string;
};

export const categories: { id: CatalogFilter; label: string }[] = [
  { id: "todos", label: "Todos los Eventos" },
  { id: "electronica", label: "Música Electrónica" },
  { id: "indie", label: "Indie & Rock" },
  { id: "cultural", label: "Festivales Culturales" },
  { id: "urbano", label: "Urbano & Trap" },
  { id: "deportes", label: "Deportes" },
];

export type CatalogSort = "relevancia" | "fecha" | "populares" | "nombre";

export const sortOptions: { id: CatalogSort; label: string }[] = [
  { id: "relevancia", label: "Relevancia" },
  { id: "fecha", label: "Fecha más próxima" },
  { id: "populares", label: "Más populares" },
  { id: "nombre", label: "Nombre (A–Z)" },
];

/** En curso primero, luego en venta y al final los que aún no abren venta. */
const STATUS_RANK: Record<EventStatus, number> = { live: 0, selling: 1, upcoming: 2, done: 3 };

/** Qué tan bien coincide la búsqueda: 0 = el nombre empieza así, 1 = el nombre la contiene, 2 = otro campo. */
function searchRank(f: Festival, search: string) {
  if (!search) return 0;
  const name = f.name.toLowerCase();
  if (name.startsWith(search)) return 0;
  return name.includes(search) ? 1 : 2;
}

const byDate = (a: Festival, b: Festival) => a.startsOn.localeCompare(b.startsOn);

/** Devuelve una copia ordenada; `search` (ya en minúsculas) solo pesa en "relevancia". */
export function sortFestivals(list: Festival[], sort: CatalogSort, search = ""): Festival[] {
  const cmp: Record<CatalogSort, (a: Festival, b: Festival) => number> = {
    relevancia: (a, b) =>
      searchRank(a, search) - searchRank(b, search) ||
      STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
      b.occupancy - a.occupancy ||
      byDate(a, b),
    fecha: (a, b) => byDate(a, b) || a.name.localeCompare(b.name, "es"),
    populares: (a, b) => b.occupancy - a.occupancy || byDate(a, b),
    nombre: (a, b) => a.name.localeCompare(b.name, "es"),
  };
  return [...list].sort(cmp[sort]);
}

function scene(sky: [string, string], glow: string, opts: { beams?: boolean; crowd?: string } = {}) {
  const crowd = opts.crowd ?? "#020617";
  const layers = [
    // siluetas del público
    `radial-gradient(circle at 50% 100%, ${crowd} 55%, transparent 57%) left bottom / 26px 38px repeat-x`,
    `radial-gradient(circle at 50% 100%, ${crowd} 55%, transparent 57%) 13px calc(100% - 14px) / 30px 34px repeat-x`,
    `linear-gradient(180deg, transparent 62%, ${crowd} 100%)`,
  ];
  if (opts.beams) {
    layers.push(
      "conic-gradient(from 160deg at 30% 0%, transparent 0deg, rgb(255 255 255 / 0.22) 8deg, transparent 16deg)",
      "conic-gradient(from 185deg at 70% 0%, transparent 0deg, rgb(255 255 255 / 0.22) 8deg, transparent 16deg)",
    );
  }
  layers.push(`radial-gradient(ellipse at 50% 38%, ${glow} 0%, transparent 55%)`, `linear-gradient(170deg, ${sky[0]}, ${sky[1]})`);
  return layers.join(", ");
}

/** Fondo de respaldo por categoría (para eventos sin imagen). */
const FALLBACK: Record<Category | "default", string> = {
  electronica: scene(["#1e1b4b", "#0f172a"], "rgb(147 51 234 / 0.9)", { beams: true }),
  indie: scene(["#7c2d12", "#1c1917"], "rgb(251 146 60 / 0.9)", { beams: true }),
  urbano: scene(["#450a0a", "#0f172a"], "rgb(239 68 68 / 0.8)", { beams: true }),
  cultural: scene(["#3f6212", "#14532d"], "rgb(217 249 157 / 0.75)", { crowd: "#1a2e05" }),
  futbol: scene(["#14532d", "#052e16"], "rgb(255 255 255 / 0.55)", { beams: true, crowd: "#022c22" }),
  baloncesto: scene(["#7c2d12", "#1c1917"], "rgb(251 146 60 / 0.85)", { beams: true }),
  combate: scene(["#450a0a", "#0c0a09"], "rgb(248 113 113 / 0.85)", { beams: true }),
  atletismo: scene(["#0369a1", "#0c4a6e"], "rgb(253 224 71 / 0.8)", { crowd: "#082f49" }),
  ciclismo: scene(["#0f766e", "#042f2e"], "rgb(94 234 212 / 0.8)", { crowd: "#022c22" }),
  motor: scene(["#1e293b", "#020617"], "rgb(250 204 21 / 0.8)", { beams: true }),
  otro_deporte: scene(["#1d4ed8", "#172554"], "rgb(147 197 253 / 0.8)", { beams: true }),
  default: scene(["#0f172a", "#020617"], "rgb(96 165 250 / 0.85)", { beams: true }),
};

export const fallbackBackground = (category: Category | null) => FALLBACK[category ?? "default"];
