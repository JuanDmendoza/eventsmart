"use server";

import { revalidatePath } from "next/cache";
import { revalidatePublicPath } from "@/lib/i18n/revalidate";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { checkEventImage, destroyImage, eventImagePublicId, signEventImageUpload, type SignUploadResult } from "@/lib/cloudinary";
import { createRateLimiter } from "@/lib/rateLimit";
import { canonicalCity } from "@/lib/colombiaCities";
import { isEventCategory } from "@/lib/eventCategories";
import { eventOver } from "@/lib/services/ticketRules";
import { createClient } from "@/lib/supabase/server";
import { MAX_PASSES, PASS_NAME_MAX, isPassName } from "@/lib/passes";
import type { EventStatus, PassOffer } from "@/lib/types";

/** `savedId`: el evento quedó creado aunque algo posterior falló; el formulario lo usa para que reintentar actualice en vez de duplicar. */
export type EventFormState = { error?: string; fields?: Partial<Record<FieldName, string>>; savedId?: string } | undefined;

type FieldName =
  | "name"
  | "slug"
  | "venue"
  | "city"
  | "startsOn"
  | "endsOn"
  | "startTime"
  | "endTime"
  | "capacity"
  | "image"
  | "description"
  | "maxPerUser"
  | "passes";

const STATUSES: EventStatus[] = ["live", "selling", "upcoming", "done"];
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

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
    start_time: text(fd, "startTime") || null,
    end_time: text(fd, "endTime") || null,
    capacity: Number(text(fd, "capacity")),
    image_url: text(fd, "imageUrl") || null,
    description: text(fd, "description") || null,
    max_per_user: Number(text(fd, "maxPerUser")),
    user_cancellable: fd.get("userCancellable") === "on",
  };

  // Pases a la venta: filas pass_<i>_name / _price / _zone / _capacity, en el orden en que se muestran.
  const passes: (PassOffer & { position: number })[] = [];
  let passError: string | undefined;
  const passCount = Math.min(MAX_PASSES, Math.max(0, Number(text(fd, "passCount")) || 0));
  for (let i = 0; i < passCount && !passError; i++) {
    const pass = text(fd, `pass_${i}_name`).replace(/\s+/g, " ");
    const raw = text(fd, `pass_${i}_price`).replace(/[.\s]/g, "");
    const price = Number(raw);
    const zone = text(fd, `pass_${i}_zone`);
    const rawCap = text(fd, `pass_${i}_capacity`).replace(/[.\s]/g, "");
    const capacity = rawCap === "" ? null : Number(rawCap);
    if (!pass && !raw && !zone && !rawCap) continue; // fila vacía: se ignora
    if (!isPassName(pass)) passError = `Escribe el nombre de cada pase (máx. ${PASS_NAME_MAX} caracteres).`;
    else if (passes.some((p) => p.pass.toLowerCase() === pass.toLowerCase())) passError = `El pase "${pass}" está repetido.`;
    // Vacío no es "gratis": Number("") daría 0. Para un pase gratis hay que escribir 0.
    else if (raw === "") passError = `Escribe el precio de ${pass} (0 si es gratis).`;
    else if (!Number.isInteger(price) || price < 0 || price > 100_000_000) passError = `Precio inválido para ${pass}.`;
    else if (!zone || zone.length > 80) passError = `Indica la zona de ${pass}.`;
    else if (capacity !== null && (!Number.isInteger(capacity) || capacity <= 0)) passError = `El aforo de ${pass} debe ser un entero mayor a 0 (o vacío).`;
    else passes.push({ pass, price, zone, capacity, position: passes.length });
  }

  const fields: Partial<Record<FieldName, string>> = {};
  if (!input.name) fields.name = "Escribe el nombre del evento.";
  if (!SLUG_RE.test(input.slug)) fields.slug = "Solo minúsculas, números y guiones (ej. sunset-2026).";
  if (!input.venue) fields.venue = "Indica la sede.";
  if (text(fd, "city") && !input.city) fields.city = "Elige una ciudad de Colombia de la lista.";
  if (!DATE_RE.test(input.starts_on)) fields.startsOn = "Fecha inválida.";
  if (!DATE_RE.test(input.ends_on)) fields.endsOn = "Fecha inválida.";
  else if (input.ends_on < input.starts_on) fields.endsOn = "Debe ser igual o posterior a la fecha de inicio.";
  if (input.start_time && !TIME_RE.test(input.start_time)) fields.startTime = "Hora inválida.";
  if (input.end_time && !TIME_RE.test(input.end_time)) fields.endTime = "Hora inválida.";
  else if (input.end_time && !input.start_time) fields.startTime = "Indica también la hora de inicio.";
  if (!Number.isInteger(input.capacity) || input.capacity <= 0) fields.capacity = "Debe ser un número entero mayor a 0.";
  else if (!passError && passes.some((p) => p.capacity !== null && p.capacity > input.capacity)) {
    passError = "El aforo de un pase no puede superar el aforo del evento.";
  }
  // Solo se aceptan URLs de nuestra carpeta de Cloudinary: nadie puede colar una imagen externa por el formulario.
  if (input.image_url && !eventImagePublicId(input.image_url)) fields.image = "La imagen no pertenece al almacenamiento del proyecto.";
  if (input.description && input.description.length > 4000) fields.description = "Máximo 4000 caracteres.";
  if (!Number.isInteger(input.max_per_user) || input.max_per_user < 1 || input.max_per_user > 20) fields.maxPerUser = "Entre 1 y 20.";
  if (passError) fields.passes = passError;
  if (!STATUSES.includes(input.status)) return { error: "Estado inválido." };
  if (input.category && !isEventCategory(input.category)) return { error: "Categoría inválida." };
  if (Object.keys(fields).length > 0) return { error: "Revisa los campos marcados.", fields };

  // Misma regla que la finalización automática (public.finalize_past_events): un evento que ya terminó
  // solo puede estar "Finalizado". Así tampoco se reactiva uno sin cambiarle las fechas.
  if (input.status !== "done" && eventOver(input)) {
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

    // El aforo (del evento y de cada pase) no puede quedar por debajo de los boletos ya emitidos. La base
    // lo garantiza (guard_event_capacity / guard_pass_capacity); comprobarlo antes da el aviso en el campo
    // y evita guardar el evento y que luego fallen sus pases.
    const capacityError = await checkCapacities(supabase, id, input.capacity, passes);
    if (capacityError) return capacityError;
  }

  // Imagen nueva: su peso real en Cloudinary (el límite del navegador se puede saltar).
  if (input.image_url && input.image_url !== previousImage) {
    const check = await checkEventImage(input.image_url);
    if (check === "too_big") return { error: "Revisa los campos marcados.", fields: { image: "La imagen supera el máximo de 5 MB." } };
    if (check === "missing") return { error: "Revisa los campos marcados.", fields: { image: "La imagen ya no está disponible: súbela de nuevo." } };
    if (check === "unknown") return { error: "No se pudo verificar la imagen. Intenta guardar de nuevo." };
  }

  const { data: saved, error } = id
    ? await supabase.from("events").update(input).eq("id", id).select("id").single()
    : await supabase.from("events").insert(input).select("id").single();

  if (error) {
    if (error.code === "23505") return { error: "Ya existe un evento con ese identificador.", fields: { slug: "Elige otro identificador." } };
    if (error.code === "23514") return { error: "Revisa las fechas y el aforo." };
    // P0001: aforo menor que los boletos emitidos (una reserva entró justo después de la comprobación).
    if (error.code === "P0001") return { error: "Revisa los campos marcados.", fields: { capacity: error.message } };
    return { error: `No se pudo guardar el evento: ${error.message}` };
  }

  // Pases: se quitan los que ya no están en la lista y se guardan los demás. Quitar o renombrar un pase
  // no toca los boletos ya emitidos (guardan su propio pase, zona y precio).
  const { data: current, error: readError } = await supabase.from("event_passes").select("pass").eq("event_id", saved.id);
  const keep = new Set(passes.map((p) => p.pass));
  const removed = ((current ?? []) as { pass: string }[]).map((p) => p.pass).filter((p) => !keep.has(p));
  const [del, up] = await Promise.all([
    removed.length ? supabase.from("event_passes").delete().eq("event_id", saved.id).in("pass", removed) : Promise.resolve({ error: null }),
    passes.length
      ? supabase.from("event_passes").upsert(passes.map((p) => ({ ...p, event_id: saved.id })), { onConflict: "event_id,pass" })
      : Promise.resolve({ error: null }),
  ]);
  const passSaveError = readError ?? del.error ?? up.error;
  if (passSaveError) {
    revalidatePath("/admin/eventos", "layout");
    // P0001: aforo de un pase menor que sus boletos emitidos (guard_pass_capacity).
    const fields = passSaveError.code === "P0001" ? { passes: passSaveError.message } : undefined;
    return { error: `El evento se guardó, pero no los pases: ${passSaveError.message}. Revisa y guarda de nuevo.`, fields, savedId: saved.id };
  }

  // Si se reemplazó o quitó la imagen, se borra la anterior para no dejar archivos huérfanos.
  const oldId = previousImage !== input.image_url ? eventImagePublicId(previousImage) : null;
  if (oldId) await destroyImage(oldId);

  // "layout" incluye /admin/eventos/[slug]/editar; si no, el navegador reutiliza la versión en caché del formulario con la imagen anterior.
  revalidatePath("/admin/eventos", "layout");
  revalidatePublicPath(`/eventos/${input.slug}`);
  redirect("/admin/eventos");
}

/** Error del formulario si el aforo del evento o de algún pase queda por debajo de sus boletos vigentes. */
async function checkCapacities(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  capacity: number,
  passes: { pass: string; capacity: number | null }[],
): Promise<EventFormState> {
  const [eventStats, passStats] = await Promise.all([
    supabase.from("event_stats").select("reserved").eq("event_id", eventId).maybeSingle(),
    supabase.from("event_pass_stats").select("pass, reserved").eq("event_id", eventId),
  ]);
  if (eventStats.error || passStats.error) {
    return { error: `No se pudo comprobar el aforo: ${(eventStats.error ?? passStats.error)!.message}` };
  }

  const reserved = Number(eventStats.data?.reserved ?? 0);
  if (capacity < reserved) {
    return {
      error: "Revisa los campos marcados.",
      fields: { capacity: `Ya hay ${reserved} boleto(s) emitidos: el aforo no puede ser menor.` },
    };
  }

  const byPass = new Map((passStats.data ?? []).map((r) => [r.pass, Number(r.reserved ?? 0)]));
  for (const p of passes) {
    const passReserved = byPass.get(p.pass) ?? 0;
    if (p.capacity !== null && p.capacity < passReserved) {
      return {
        error: "Revisa los campos marcados.",
        fields: { passes: `${p.pass} ya tiene ${passReserved} boleto(s) emitidos: su aforo no puede ser menor.` },
      };
    }
  }
  return undefined;
}

/** Firmas de subida por admin: de sobra para editar eventos, pero corta un bucle que llene Cloudinary. */
const signLimit = createRateLimiter(30, 60 * 60 * 1000);

/** Firma una subida directa a Cloudinary (una imagen, nombre decidido por el servidor). */
export async function signImageUpload(): Promise<SignUploadResult> {
  const user = await requireRole("admin");
  if (!signLimit(user.id)) return { error: "Subiste muchas imágenes seguidas. Espera un rato e intenta de nuevo." };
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
