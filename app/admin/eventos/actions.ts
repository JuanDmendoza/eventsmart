"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { EVENT_IMAGES_BUCKET, pathFromPublicUrl } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";
import type { EventStatus } from "@/lib/types";

export type EventFormState = { error?: string; fields?: Partial<Record<FieldName, string>> } | undefined;

type FieldName = "name" | "slug" | "venue" | "startsOn" | "endsOn" | "capacity" | "image";

const STATUSES: EventStatus[] = ["live", "selling", "upcoming", "done"];
const CATEGORIES = ["electronica", "indie", "cultural", "urbano"];
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/**
 * Crea o actualiza un evento. La imagen ya viene subida desde el navegador
 * (directo a Storage, sin pasar por el límite de tamaño de las server actions);
 * aquí solo llega su URL pública.
 */
export async function saveEvent(_prev: EventFormState, fd: FormData): Promise<EventFormState> {
  await requireRole("admin");

  const id = text(fd, "id") || null;
  const input = {
    name: text(fd, "name"),
    slug: text(fd, "slug"),
    venue: text(fd, "venue"),
    city: text(fd, "city") || null,
    genre: text(fd, "genre") || null,
    category: text(fd, "category") || null,
    status: text(fd, "status") as EventStatus,
    starts_on: text(fd, "startsOn"),
    ends_on: text(fd, "endsOn"),
    capacity: Number(text(fd, "capacity")),
    image_url: text(fd, "imageUrl") || null,
  };

  const fields: Partial<Record<FieldName, string>> = {};
  if (!input.name) fields.name = "Escribe el nombre del evento.";
  if (!SLUG_RE.test(input.slug)) fields.slug = "Solo minúsculas, números y guiones (ej. sunset-2026).";
  if (!input.venue) fields.venue = "Indica la sede.";
  if (!DATE_RE.test(input.starts_on)) fields.startsOn = "Fecha inválida.";
  if (!DATE_RE.test(input.ends_on)) fields.endsOn = "Fecha inválida.";
  else if (input.ends_on < input.starts_on) fields.endsOn = "Debe ser igual o posterior a la fecha de inicio.";
  if (!Number.isInteger(input.capacity) || input.capacity <= 0) fields.capacity = "Debe ser un número entero mayor a 0.";
  // Solo se aceptan URLs de nuestro bucket: nadie puede colar una imagen externa por el formulario.
  if (input.image_url && !pathFromPublicUrl(input.image_url)) fields.image = "La imagen no pertenece al almacenamiento del proyecto.";
  if (!STATUSES.includes(input.status)) return { error: "Estado inválido." };
  if (input.category && !CATEGORIES.includes(input.category)) return { error: "Categoría inválida." };
  if (Object.keys(fields).length > 0) return { error: "Revisa los campos marcados.", fields };

  const supabase = await createClient();

  let previousImage: string | null = null;
  if (id) {
    const { data } = await supabase.from("events").select("image_url").eq("id", id).maybeSingle();
    if (!data) return { error: "El evento ya no existe." };
    previousImage = data.image_url;
  }

  const { error } = id ? await supabase.from("events").update(input).eq("id", id) : await supabase.from("events").insert(input);

  if (error) {
    if (error.code === "23505") return { error: "Ya existe un evento con ese identificador.", fields: { slug: "Elige otro identificador." } };
    if (error.code === "23514") return { error: "Revisa las fechas y el aforo." };
    return { error: `No se pudo guardar el evento: ${error.message}` };
  }

  // Si se reemplazó o quitó la imagen, se borra la anterior para no dejar archivos huérfanos.
  const oldPath = previousImage !== input.image_url ? pathFromPublicUrl(previousImage) : null;
  if (oldPath) await supabase.storage.from(EVENT_IMAGES_BUCKET).remove([oldPath]);

  revalidatePath("/admin/eventos");
  redirect("/admin/eventos");
}
