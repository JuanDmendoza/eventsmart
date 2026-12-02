import type { EventCategory } from "@/lib/types";

/* =========================================================
   Categorías de eventos: única fuente para el formulario del
   admin, la validación del servidor y los íconos de la lista.
   ========================================================= */

export type CategoryGroup = "musica" | "cultura" | "deportes";

export const CATEGORY_GROUPS: { id: CategoryGroup; label: string }[] = [
  { id: "musica", label: "Música" },
  { id: "cultura", label: "Cultura" },
  { id: "deportes", label: "Deportes" },
];

export const EVENT_CATEGORIES: { value: EventCategory; label: string; group: CategoryGroup; icon: string }[] = [
  { value: "electronica", label: "Música Electrónica", group: "musica", icon: "🎵" },
  { value: "indie", label: "Indie & Rock", group: "musica", icon: "🎸" },
  { value: "urbano", label: "Urbano & Trap", group: "musica", icon: "🎤" },
  { value: "cultural", label: "Festival Cultural", group: "cultura", icon: "🎭" },
  { value: "futbol", label: "Fútbol", group: "deportes", icon: "⚽" },
  { value: "baloncesto", label: "Baloncesto", group: "deportes", icon: "🏀" },
  { value: "combate", label: "Boxeo y combate", group: "deportes", icon: "🥊" },
  { value: "atletismo", label: "Running y atletismo", group: "deportes", icon: "🏃" },
  { value: "ciclismo", label: "Ciclismo", group: "deportes", icon: "🚴" },
  { value: "motor", label: "Automovilismo y motor", group: "deportes", icon: "🏎" },
  { value: "otro_deporte", label: "Otro deporte", group: "deportes", icon: "🏅" },
];

export const isEventCategory = (v: string): v is EventCategory => EVENT_CATEGORIES.some((c) => c.value === v);

export const categoryInfo = (v: string | null | undefined) => EVENT_CATEGORIES.find((c) => c.value === v);
