"use client";

import Link from "next/link";
import { startTransition, useActionState, useCallback, useRef, useState } from "react";
import { COLOMBIA_CITIES } from "@/lib/colombiaCities";
import { CATEGORY_GROUPS, EVENT_CATEGORIES, categoryInfo, type CategoryGroup } from "@/lib/eventCategories";
import { MAX_IMAGE_BYTES, validateImage } from "@/lib/storage";
import type { EventInput, EventStatus } from "@/lib/types";
import { Card } from "../_components/ui";
import { discardImage, saveEvent, signImageUpload } from "./actions";

const STATUS_OPTIONS: { value: EventStatus; label: string }[] = [
  { value: "upcoming", label: "Próximo" },
  { value: "selling", label: "Activo / En venta" },
  { value: "live", label: "En curso" },
  { value: "done", label: "Finalizado" },
];

// El campo libre de "género" cambia de nombre y ejemplo según el tipo de evento.
const GENRE_FIELD: Record<CategoryGroup | "none", { label: string; placeholder: string }> = {
  none: { label: "Género / Disciplina", placeholder: "Ej. Electrónica / Pop · Fútbol profesional" },
  musica: { label: "Género musical", placeholder: "Electrónica / Pop" },
  cultura: { label: "Tipo de festival", placeholder: "Gastronomía, teatro, arte…" },
  deportes: { label: "Disciplina / Competencia", placeholder: "Ej. Liga BetPlay · Maratón 21K · Peso welter" },
};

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

/** Sube la imagen directo a Cloudinary con una firma emitida por el servidor; devuelve su URL https. */
async function uploadToCloudinary(file: File): Promise<string> {
  const { uploadUrl, fields } = await signImageUpload();
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.append(k, v);
  body.append("file", file);
  const res = await fetch(uploadUrl, { method: "POST", body });
  const json = (await res.json().catch(() => null)) as { secure_url?: string; error?: { message?: string } } | null;
  if (!res.ok || !json?.secure_url) throw new Error(json?.error?.message ?? `Cloudinary respondió ${res.status}`);
  return json.secure_url;
}

export default function EventForm({ initial }: { initial?: EventInput }) {
  const editing = Boolean(initial?.id);
  const [state, formAction, saving] = useActionState(saveEvent, undefined);

  const [slug, setSlug] = useState(initial?.slug ?? "");
  const slugTouched = useRef(editing); // al editar, el identificador no se recalcula solo
  const [category, setCategory] = useState<string>(initial?.category ?? "");
  const genreField = GENRE_FIELD[categoryInfo(category)?.group ?? "none"];

  // Imagen: `file` es la elegida y aún no guardada; `imageUrl` la que quedará en el evento.
  const [file, setFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(initial?.imageUrl ?? null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  // Si el guardado falla después de subir, se reutiliza la misma subida al reintentar.
  const uploaded = useRef<{ file: File; url: string } | null>(null);

  // Vista previa local: la URL blob: se crea al conectar el <img> y se revoca al desconectarlo.
  // Así, si la página se oculta (Activity) y vuelve a mostrarse, se crea otra en vez de quedar una URL ya revocada.
  const previewRef = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img || !file) return;
      const url = URL.createObjectURL(file);
      img.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [file],
  );

  const pickFile = (f: File | undefined) => {
    if (!f) return;
    const err = validateImage(f);
    setImageError(err);
    if (!err) setFile(f);
  };

  const discardUnsavedUpload = () => {
    const prev = uploaded.current;
    if (prev) void discardImage(prev.url).catch(() => {});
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
        try {
          finalUrl = await uploadToCloudinary(file);
        } catch (err) {
          setImageError(`No se pudo subir la imagen: ${err instanceof Error ? err.message : "error desconocido"}`);
          return;
        } finally {
          setUploading(false);
        }
        uploaded.current = { file, url: finalUrl };
      }
    }

    fd.set("imageUrl", finalUrl ?? "");
    startTransition(() => formAction(fd));
  }

  const busy = uploading || saving;
  const shown = Boolean(file) || Boolean(imageUrl);
  const f = state?.fields ?? {};

  return (
    <form onSubmit={onSubmit} noValidate>
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}

      {initial?.status === "done" && (
        <p className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-[12.5px] text-muted">
          <strong className="text-ink">Este evento está finalizado.</strong> Para reactivarlo, cambia el <strong>Estado</strong> y
          actualiza la <strong>fecha de cierre</strong> si ya pasó. Sus boletos e historial de accesos se conservan.
        </p>
      )}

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
          <Field label="Ciudad" error={f.city} hint="Escribe y elige una ciudad de la lista.">
            <input
              name="city"
              list="colombia-cities"
              autoComplete="off"
              defaultValue={initial?.city}
              placeholder="Bogotá"
              className={`${inputCls} ${f.city ? "border-rose-300" : "border-slate-200"}`}
            />
            <datalist id="colombia-cities">
              {COLOMBIA_CITIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.department}
                </option>
              ))}
            </datalist>
          </Field>

          <Field label="Categoría del catálogo">
            <select
              name="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={`${inputCls} cursor-pointer border-slate-200`}
            >
              <option value="">Sin categoría</option>
              {CATEGORY_GROUPS.map((g) => (
                <optgroup key={g.id} label={g.label}>
                  {EVENT_CATEGORIES.filter((c) => c.group === g.id).map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.icon} {c.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </Field>
          <Field label={genreField.label}>
            <input name="genre" defaultValue={initial?.genre} placeholder={genreField.placeholder} className={`${inputCls} border-slate-200`} />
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
            {file ? (
              // blob: (vista previa local) no pasa por next/image; el src lo pone previewRef
              // eslint-disable-next-line @next/next/no-img-element
              <img key="preview" ref={previewRef} alt="Vista previa de la imagen del evento" className="absolute inset-0 size-full object-cover" />
            ) : imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key="saved" src={imageUrl} alt="Imagen actual del evento" className="absolute inset-0 size-full object-cover" />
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
