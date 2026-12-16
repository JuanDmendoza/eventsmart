"use client";

import Image from "next/image";
import { useState } from "react";
import { useLocale, useT } from "@/components/i18n/I18nProvider";
import Link from "@/components/i18n/Link";
import { SKIP_TARGET } from "@/components/layout/skipLink";
import { useNavbarSearch } from "../preloader/PreloaderGate";
import { categoryInfo } from "@/lib/eventCategories";
import {
  categories,
  sortFestivals,
  sortOptions,
  type CatalogFilter,
  type CatalogSort,
  type Festival,
  type TagTone,
} from "./festivals";

const toneClass: Record<TagTone, string> = {
  white: "bg-white text-ink",
  // 600/700: texto blanco con contraste AA.
  red: "bg-rose-600 text-white",
  green: "bg-emerald-700 text-white",
  gold: "bg-amber-400 text-ink",
};

function CalendarIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.2">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

const chevron = (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5">
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

/** Selector de ciudad: solo lista las ciudades que tienen eventos publicados. */
function CitySelect({ cities, value, onChange }: { cities: string[]; value: string; onChange: (v: string) => void }) {
  const t = useT();
  return (
    <label className="relative flex items-center">
      <span className="sr-only">{t.catalog.cityLabel}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`cursor-pointer appearance-none rounded-lg border bg-white py-2 pl-3.5 pr-8 text-xs font-semibold text-ink outline-none transition-colors hover:border-slate-300 focus:border-brand ${
          value ? "border-brand" : "border-slate-200"
        }`}
      >
        <option value="">{t.catalog.allCities}</option>
        {cities.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-3 text-muted">{chevron}</span>
    </label>
  );
}

/** Orden del catálogo. "Relevancia" es el predeterminado, por eso solo los demás se resaltan. */
function SortSelect({ value, onChange }: { value: CatalogSort; onChange: (v: CatalogSort) => void }) {
  const t = useT();
  return (
    <label className="relative flex items-center">
      <span className="sr-only">{t.catalog.sortLabel}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as CatalogSort)}
        className={`cursor-pointer appearance-none rounded-lg border bg-white py-2 pl-3.5 pr-8 text-xs font-semibold text-ink outline-none transition-colors hover:border-slate-300 focus:border-brand ${
          value !== "relevancia" ? "border-brand" : "border-slate-200"
        }`}
      >
        {sortOptions.map((o) => (
          <option key={o} value={o}>
            {t.catalog.sort[o]}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-3 text-muted">{chevron}</span>
    </label>
  );
}

function matchesFilter(f: Festival, filter: CatalogFilter) {
  if (filter === "todos") return true;
  if (filter === "deportes") return categoryInfo(f.category)?.group === "deportes";
  return f.category === filter;
}

export default function Catalog({ festivals }: { festivals: Festival[] }) {
  const t = useT();
  const locale = useLocale();
  const [active, setActive] = useState<CatalogFilter>("todos");
  const [city, setCity] = useState("");
  const [sort, setSort] = useState<CatalogSort>("relevancia");
  const search = useNavbarSearch().trim().toLowerCase();

  const cities = [...new Set(festivals.map((f) => f.city).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b, locale));
  // Si la ciudad elegida ya no tiene eventos (se actualizó el catálogo), se ignora el filtro.
  const activeCity = cities.includes(city) ? city : "";

  const visible = sortFestivals(
    festivals.filter(
      (f) =>
        matchesFilter(f, active) &&
        (!activeCity || f.city === activeCity) &&
        (!search || `${f.name} ${f.city ?? ""} ${f.venue}`.toLowerCase().includes(search)),
    ),
    sort,
    search,
    locale,
  );

  return (
    <main id={SKIP_TARGET} className="relative flex-1 bg-slate-50">
      <div aria-hidden="true" className="dot-grid pointer-events-none fixed inset-0 opacity-25" />

      <div className="relative mx-auto max-w-[1320px] px-4 pb-20 pt-8 md:px-7 md:pt-14">
        {/* Encabezado */}
        <header className="mb-6 md:mb-9">
          <h1 className="text-[clamp(26px,4vw,46px)] font-extrabold leading-[1.15] tracking-[-0.03em] text-ink">
            {t.catalog.titleLead}
            <span className="ml-1.5 inline-block align-[-2px] font-script text-[1.3em] font-normal tracking-normal text-brand">
              {t.catalog.titleAccent}
            </span>
          </h1>
          <p className="mt-2 max-w-[660px] text-[12.5px] md:text-[13.5px] leading-relaxed text-muted">{t.catalog.intro}</p>
        </header>

        {/* Filtros */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 md:mb-6 md:gap-4">
          {/* En teléfono los filtros se desplazan en horizontal */}
          <div
            role="group"
            aria-label={t.catalog.filtersLabel}
            className="-mx-4 flex w-[calc(100%+2rem)] items-center gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:w-auto md:flex-wrap md:overflow-visible md:px-0"
          >
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setActive(c)}
                aria-pressed={active === c}
                className={`shrink-0 cursor-pointer rounded-full border px-4 py-[7px] text-xs font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                  active === c
                    ? "border-brand bg-brand text-white shadow-[0_2px_8px_rgba(37,99,235,0.25)]"
                    : "border-slate-200 bg-white text-ink hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                {t.catalog.filters[c]}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2.5">
            <CitySelect cities={cities} value={activeCity} onChange={setCity} />
            <SortSelect value={sort} onChange={setSort} />
          </div>
        </div>

        {/* Cantidad de resultados: se anuncia al cambiar los filtros o la búsqueda. */}
        <p className="sr-only" role="status" aria-live="polite">
          {t.catalog.results(visible.length)}
        </p>

        {/* Masonry */}
        {visible.length > 0 ? (
          <ul className="columns-2 gap-2.5 md:columns-3 md:gap-4 xl:columns-4">
            {visible.map((f) => (
              <li key={f.id} className="break-inside-avoid">
                <Link
                  href={`/eventos/${f.id}`}
                  aria-label={`${f.name} · ${t.catalog.tags[f.tag]} · ${f.date} · ${f.city ?? f.venue}`}
                  className="group relative mb-2.5 block h-[calc(var(--h)*0.66)] cursor-pointer break-inside-avoid outline-none focus-visible:ring-3 focus-visible:ring-brand overflow-hidden rounded-xl bg-ink shadow-[0_8px_24px_-6px_rgba(15,23,42,0.18)] md:mb-4 md:h-(--h) md:rounded-2xl"
                  style={{ "--h": `${f.height}px` } as React.CSSProperties}
                >
                  <div
                    className="absolute inset-0 transition-transform duration-700 ease-smooth group-hover:scale-105"
                    style={{ background: f.background }}
                  >
                    {f.image && (
                      <Image
                        src={f.image}
                        alt=""
                        fill
                        sizes="(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw"
                        className="object-cover"
                      />
                    )}
                  </div>
                  <div className="absolute inset-0 flex flex-col justify-between bg-linear-to-b from-ink/35 via-transparent via-45% to-ink/80 p-2 md:p-3">
                    <div className="flex flex-wrap items-start justify-between gap-1 md:gap-2">
                      <span aria-hidden="true" className="flex items-center gap-1 rounded-full border border-white/15 bg-ink/65 px-2 py-0.5 text-[8.5px] md:gap-1.5 md:px-2.5 md:py-1 md:text-[10px] font-extrabold tracking-[0.04em] text-white backdrop-blur-md">
                        <CalendarIcon />
                        {f.date}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[8.5px] font-extrabold shadow md:px-2.5 md:py-1 md:text-[10px] ${toneClass[f.tone]}`}
                      >
                        {t.catalog.tags[f.tag]}
                      </span>
                    </div>
                    {/* En teléfono (sin hover) el nombre siempre está visible */}
                    <div className="transition-all duration-300 md:translate-y-2 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100 md:group-focus-visible:translate-y-0 md:group-focus-visible:opacity-100">
                      <h2 className="text-[12.5px] leading-tight font-extrabold md:text-base tracking-[-0.01em] text-white">{f.name}</h2>
                      <p className="text-[10px] text-white/90 md:text-[11.5px]">
                        <span aria-hidden="true">📍 </span>
                        {f.city ?? f.venue}
                      </p>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center text-sm text-muted">
            {festivals.length === 0 ? t.catalog.empty : t.catalog.noMatches}
          </div>
        )}
      </div>
    </main>
  );
}
