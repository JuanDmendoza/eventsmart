"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { destroyImage, eventImagePublicId, signEventImageUpload, type SignedUpload } from "@/lib/cloudinary";
import { canonicalCity } from "@/lib/colombiaCities";
import { isEventCategory } from "@/lib/eventCategories";
import { createClient } from "@/lib/supabase/server";
import { PASS_TYPES } from "@/lib/passes";
import type { EventStatus, PassOffer } from "@/lib/types";

/** `savedId`: el evento quedó creado aunque algo posterior falló; el formulario lo usa para que reintentar actualice en vez de duplicar. */
export type EventFormState = { error?: string; fields?: Partial<Record<FieldName, string>>; savedId?: string } | undefined;

type FieldName = "name" | "slug" | "venue" | "city" | "startsOn" | "endsOn" | "capacity" | "image" | "description" | "maxPerUser" | "passes";

const STATUSES: EventStatus[] = ["live", "selling", "upcoming", "done"];
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/** Fecha de hoy (YYYY-MM-DD) en Colombia, comparable con las fechas de los eventos. */
const todayInColombia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());

/**
 * Crea o actualiza un evento. La imagen ya viene subida desde el navegador
 * (directo a Cloudinary, sin pasar por el límite de tamaño de las server actions);
 * aquí solo llega su URL pública.
 */
export async function saveEvent(prev: EventFormState, fd: FormData): Promise<EventFormState> {
  const result = await saveEventOnce(prev, fd);
  // Conserva el id del evento ya creado aunque el siguiente intento falle por otra cosa.
  const id = text(fd, "id");
  return result && id && !result.savedId ? { ...result, savedId: id } : result;
}

async function saveEventOnce(_prev: EventFormState, fd: FormData): Promise<EventFormState> {
  await requireRole("admin");

  const id = text(fd, "id") || null;
  const input = {
    name: text(fd, "name"),
    slug: text(fd, "slug"),
    venue: text(fd, "venue"),
    // Siempre el nombre oficial ("BOGOTA" → "Bogotá"), para no tener la misma ciudad escrita de varias formas.
    city: canonicalCity(text(fd, "city")),
    genre: text(fd, "genre") || null,
    category: text(fd, "category") || null,
    status: text(fd, "status") as EventStatus,
    starts_on: text(fd, "startsOn"),
    ends_on: text(fd, "endsOn"),
    capacity: Number(text(fd, "capacity")),
    image_url: text(fd, "imageUrl") || null,
    description: text(fd, "description") || null,
    max_per_user: Number(text(fd, "maxPerUser")),
    user_cancellable: fd.get("userCancellable") === "on",
  };

  // Pases a la venta: pass_<i>_on / pass_<i>_price / pass_<i>_zone, en el orden de PASS_TYPES.
  const passes: PassOffer[] = [];
  let passError: string | undefined;
  PASS_TYPES.forEach((pass, i) => {
    if (fd.get(`pass_${i}_on`) !== "on") return;
    const raw = text(fd, `pass_${i}_price`).replace(/[.\s]/g, "");
    const price = Number(raw);
    const zone = text(fd, `pass_${i}_zone`);
    // Vacío no es "gratis": Number("") daría 0. Para un pase gratis hay que escribir 0.
    if (raw === "") passError = `Escribe el precio de ${pass} (0 si es gratis).`;
    else if (!Number.isInteger(price) || price < 0 || price > 100_000_000) passError = `Precio inválido para ${pass}.`;
    else if (!zone || zone.length > 80) passError = `Indica la zona de ${pass}.`;
    else passes.push({ pass, price, zone });
  });

  const fields: Partial<Record<FieldName, string>> = {};
  if (!input.name) fields.name = "Escribe el nombre del evento.";
  if (!SLUG_RE.test(input.slug)) fields.slug = "Solo minúsculas, números y guiones (ej. sunset-2026).";
  if (!input.venue) fields.venue = "Indica la sede.";
  if (text(fd, "city") && !input.city) fields.city = "Elige una ciudad de Colombia de la lista.";
  if (!DATE_RE.test(input.starts_on)) fields.startsOn = "Fecha inválida.";
  if (!DATE_RE.test(input.ends_on)) fields.endsOn = "Fecha inválida.";
  else if (input.ends_on < input.starts_on) fields.endsOn = "Debe ser igual o posterior a la fecha de inicio.";
  if (!Number.isInteger(input.capacity) || input.capacity <= 0) fields.capacity = "Debe ser un número entero mayor a 0.";
  // Solo se aceptan URLs de nuestra carpeta de Cloudinary: nadie puede colar una imagen externa por el formulario.
  if (input.image_url && !eventImagePublicId(input.image_url)) fields.image = "La imagen no pertenece al almacenamiento del proyecto.";
  if (input.description && input.description.length > 4000) fields.description = "Máximo 4000 caracteres.";
  if (!Number.isInteger(input.max_per_user) || input.max_per_user < 1 || input.max_per_user > 20) fields.maxPerUser = "Entre 1 y 20.";
  if (passError) fields.passes = passError;
  if (!STATUSES.includes(input.status)) return { error: "Estado inválido." };
  if (input.category && !isEventCategory(input.category)) return { error: "Categoría inválida." };
  if (Object.keys(fields).length > 0) return { error: "Revisa los campos marcados.", fields };

  // Misma regla que la finalización automática (public.finalize_past_events): un evento con la fecha
  // de cierre vencida solo puede estar "Finalizado". Así tampoco se reactiva uno sin cambiarle las fechas.
  if (input.status !== "done" && input.ends_on < todayInColombia()) {
    return {
      error: "La fecha de cierre ya pasó: actualiza las fechas o deja el evento como Finalizado.",
      fields: { endsOn: "Elige una fecha de hoy en adelante." },
    };
  }

  const supabase = await createClient();

  let previousImage: string | null = null;
  if (id) {
    const { data } = await supabase.from("events").select("image_url").eq("id", id).maybeSingle();
    if (!data) return { error: "El evento ya no existe." };
    previousImage = data.image_url;
  }

  const { data: saved, error } = id
    ? await supabase.from("events").update(input).eq("id", id).select("id").single()
    : await supabase.from("events").insert(input).select("id").single();

  if (error) {
    if (error.code === "23505") return { error: "Ya existe un evento con ese identificador.", fields: { slug: "Elige otro identificador." } };
    if (error.code === "23514") return { error: "Revisa las fechas y el aforo." };
    return { error: `No se pudo guardar el evento: ${error.message}` };
  }

  // Pases: se quitan los que ya no se venden y se guardan los marcados. Quitar un pase no toca los
  // boletos ya emitidos (guardan su propio pase, zona y precio).
  const keep = passes.map((p) => p.pass);
  const removed = PASS_TYPES.filter((p) => !keep.includes(p));
  const [del, up] = await Promise.all([
    removed.length ? supabase.from("event_passes").delete().eq("event_id", saved.id).in("pass", removed) : Promise.resolve({ error: null }),
    passes.length
      ? supabase.from("event_passes").upsert(passes.map((p) => ({ ...p, event_id: saved.id })), { onConflict: "event_id,pass" })
      : Promise.resolve({ error: null }),
  ]);
  const passSaveError = del.error ?? up.error;
  if (passSaveError) {
    revalidatePath("/admin/eventos", "layout");
    return { error: `El evento se guardó, pero no los pases: ${passSaveError.message}. Revisa y guarda de nuevo.`, savedId: saved.id };
  }

  // Si se reemplazó o quitó la imagen, se borra la anterior para no dejar archivos huérfanos.
  const oldId = previousImage !== input.image_url ? eventImagePublicId(previousImage) : null;
  if (oldId) await destroyImage(oldId);

  // "layout" incluye /admin/eventos/[slug]/editar; si no, el navegador reutiliza la versión en caché del formulario con la imagen anterior.
  revalidatePath("/admin/eventos", "layout");
  revalidatePath(`/eventos/${input.slug}`);
  redirect("/admin/eventos");
}

/** Firma una subida directa a Cloudinary (una imagen, nombre decidido por el servidor). */
export async function signImageUpload(): Promise<SignedUpload> {
  await requireRole("admin");
  return signEventImageUpload();
}

/** Borra una imagen subida que no llegó a guardarse en ningún evento. */
export async function discardImage(url: string) {
  await requireRole("admin");
  if (typeof url !== "string") return;
  const publicId = eventImagePublicId(url);
  if (!publicId) return;
  // Si algún evento ya la usa, no se toca.
  const supabase = await createClient();
  const { count } = await supabase.from("events").select("id", { count: "exact", head: true }).eq("image_url", url);
  if (!count) await destroyImage(publicId);
}
