"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { EVENT_IMAGES_BUCKET, MAX_IMAGE_BYTES, newImagePath, validateImage } from "@/lib/storage";
import { createClient } from "@/lib/supabase/client";
import type { EventInput, EventStatus } from "@/lib/types";
import { Card } from "../_components/ui";
import { saveEvent } from "./actions";

const STATUS_OPTIONS: { value: EventStatus; label: string }[] = [
  { value: "upcoming", label: "Próximo" },
  { value: "selling", label: "Activo / En venta" },
  { value: "live", label: "En curso" },
  { value: "done", label: "Finalizado" },
];

const CATEGORY_OPTIONS = [
  { value: "", label: "Sin categoría" },
  { value: "electronica", label: "Música Electrónica" },
  { value: "indie", label: "Indie & Rock" },
  { value: "cultural", label: "Festival Cultural" },
  { value: "urbano", label: "Urbano & Trap" },
];

/** "Festival Sunset 2026" → "festival-sunset-2026" */
const slugify = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const inputCls =
  "w-full rounded-lg border bg-white px-3 py-2.5 text-[13px] text-ink outline-none transition-colors placeholder:text-faint focus:border-brand focus:ring-3 focus:ring-brand/12";

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12px] font-bold text-ink">{label}</span>
      {children}
      {error ? (
        <span className="mt-1 block text-[11.5px] font-semibold text-rose-600">{error}</span>
      ) : (
        hint && <span className="mt-1 block text-[11.5px] text-faint">{hint}</span>
      )}
    </label>
  );
}

export default function EventForm({ initial }: { initial?: EventInput }) {
  const editing = Boolean(initial?.id);
  const [state, formAction, saving] = useActionState(saveEvent, undefined);
  const supabase = useMemo(() => createClient(), []);

  const [slug, setSlug] = useState(initial?.slug ?? "");
  const slugTouched = useRef(editing); // al editar, el identificador no se recalcula solo

  // Imagen: `file` es la elegida y aún no guardada; `imageUrl` la que quedará en el evento.
  const [file, setFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(initial?.imageUrl ?? null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  // Si el guardado falla después de subir, se reutiliza la misma subida al reintentar.
  const uploaded = useRef<{ file: File; url: string; path: string } | null>(null);

  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const pickFile = (f: File | undefined) => {
    if (!f) return;
    const err = validateImage(f);
    setImageError(err);
    if (!err) setFile(f);
  };

  const discardUnsavedUpload = () => {
    const prev = uploaded.current;
    if (prev) void supabase.storage.from(EVENT_IMAGES_BUCKET).remove([prev.path]);
    uploaded.current = null;
  };

  const removeImage = () => {
    discardUnsavedUpload();
    setFile(null);
    setImageUrl(null);
    setImageError(null);
  };

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    let finalUrl = imageUrl;

    if (file) {
      if (uploaded.current?.file === file) {
        finalUrl = uploaded.current.url;
      } else {
        discardUnsavedUpload();
        setUploading(true);
        const path = newImagePath(file);
        const { error } = await supabase.storage
          .from(EVENT_IMAGES_BUCKET)
          .upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
        setUploading(false);
        if (error) {
          setImageError(`No se pudo subir la imagen: ${error.message}`);
          return;
        }
        finalUrl = supabase.storage.from(EVENT_IMAGES_BUCKET).getPublicUrl(path).data.publicUrl;
        uploaded.current = { file, url: finalUrl, path };
      }
    }

    fd.set("imageUrl", finalUrl ?? "");
    startTransition(() => formAction(fd));
  }

  const busy = uploading || saving;
  const shown = preview ?? imageUrl;
  const f = state?.fields ?? {};

  return (
    <form onSubmit={onSubmit} noValidate>
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}

      {state?.error && (
        <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-[12.5px] font-semibold text-rose-600">
          {state.error}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <Card className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Nombre del evento" error={f.name}>
              <input
                name="name"
                required
                defaultValue={initial?.name}
                placeholder="Ej. Festival Sunset 2026"
                className={`${inputCls} ${f.name ? "border-rose-300" : "border-slate-200"}`}
                onChange={(e) => {
                  if (!slugTouched.current) setSlug(slugify(e.target.value));
                }}
              />
            </Field>
          </div>

          <div className="sm:col-span-2">
            <Field label="Identificador (URL)" error={f.slug} hint="Se usa en los enlaces. Solo minúsculas, números y guiones.">
              <input
                name="slug"
                required
                value={slug}
                onChange={(e) => {
                  slugTouched.current = true;
                  setSlug(slugify(e.target.value));
                }}
                placeholder="festival-sunset-2026"
                className={`${inputCls} font-mono ${f.slug ? "border-rose-300" : "border-slate-200"}`}
              />
            </Field>
          </div>

          <Field label="Sede" error={f.venue}>
            <input name="venue" required defaultValue={initial?.venue} placeholder="Explanada Arena Norte" className={`${inputCls} ${f.venue ? "border-rose-300" : "border-slate-200"}`} />
          </Field>
          <Field label="Ciudad">
            <input name="city" defaultValue={initial?.city} placeholder="Bogotá" className={`${inputCls} border-slate-200`} />
          </Field>

          <Field label="Género musical">
            <input name="genre" defaultValue={initial?.genre} placeholder="Electrónica / Pop" className={`${inputCls} border-slate-200`} />
          </Field>
          <Field label="Categoría del catálogo">
            <select name="category" defaultValue={initial?.category ?? ""} className={`${inputCls} cursor-pointer border-slate-200`}>
              {CATEGORY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Fecha de inicio" error={f.startsOn}>
            <input type="date" name="startsOn" required defaultValue={initial?.startsOn} className={`${inputCls} ${f.startsOn ? "border-rose-300" : "border-slate-200"}`} />
          </Field>
          <Field label="Fecha de cierre" error={f.endsOn}>
            <input type="date" name="endsOn" required defaultValue={initial?.endsOn} className={`${inputCls} ${f.endsOn ? "border-rose-300" : "border-slate-200"}`} />
          </Field>

          <Field label="Aforo máximo" error={f.capacity}>
            <input
              type="number"
              name="capacity"
              min={1}
              step={1}
              required
              defaultValue={initial?.capacity}
              placeholder="2000"
              className={`${inputCls} ${f.capacity ? "border-rose-300" : "border-slate-200"}`}
            />
          </Field>
          <Field label="Estado">
            <select name="status" defaultValue={initial?.status ?? "upcoming"} className={`${inputCls} cursor-pointer border-slate-200`}>
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
        </Card>

        <Card className="flex flex-col">
          <p className="mb-1.5 text-[12px] font-bold text-ink">Imagen del evento</p>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              pickFile(e.dataTransfer.files[0]);
            }}
            className={`relative flex aspect-[4/5] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed text-center transition-colors ${
              dragging ? "border-brand bg-brand-surface" : "border-slate-300 bg-slate-50 hover:border-brand/60"
            }`}
          >
            {shown ? (
              // blob: (vista previa local) no pasa por next/image
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shown} alt="Vista previa de la imagen del evento" className="absolute inset-0 size-full object-cover" />
            ) : (
              <span className="px-6 text-[12px] text-muted">
                <span className="mb-2 block text-[28px]">🖼</span>
                <strong className="text-ink">Arrastra una imagen</strong> o haz clic para elegirla
                <span className="mt-1 block text-[11px] text-faint">JPG, PNG, WebP o AVIF · máx. {MAX_IMAGE_BYTES / 1024 / 1024} MB</span>
              </span>
            )}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="sr-only"
              onChange={(e) => {
                pickFile(e.target.files?.[0]);
                e.target.value = ""; // permite volver a elegir el mismo archivo
              }}
            />
          </label>

          {(imageError || f.image) && <p className="mt-2 text-[11.5px] font-semibold text-rose-600">{imageError ?? f.image}</p>}
          {file && !imageError && (
            <p className="mt-2 truncate text-[11.5px] text-muted">
              {file.name} · {(file.size / 1024).toFixed(0)} KB · se sube al guardar
            </p>
          )}
          {shown && (
            <button type="button" onClick={removeImage} className="mt-2 cursor-pointer self-start text-[12px] font-bold text-rose-600 hover:underline">
              Quitar imagen
            </button>
          )}
          <p className="mt-auto pt-3 text-[11px] text-faint">Recomendado: vertical 4:5, mínimo 1200 px de alto.</p>
        </Card>
      </div>

      <div className="mt-5 flex justify-end gap-2.5">
        <Link href="/admin/eventos" className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-[12.5px] font-bold text-ink hover:bg-slate-50">
          Cancelar
        </Link>
        <button
          type="submit"
          disabled={busy}
          className="cursor-pointer rounded-lg bg-brand px-5 py-2.5 text-[12.5px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
        >
          {uploading ? "Subiendo imagen…" : saving ? "Guardando…" : editing ? "Guardar cambios" : "Crear evento"}
        </button>
      </div>
    </form>
  );
}
