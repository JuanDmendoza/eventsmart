import { connection } from "next/server";
import { Suspense } from "react";
import Catalog from "@/components/catalog/Catalog";
import NavAccount, { NavUserLinks } from "@/components/layout/NavAccount";
import type { PreloaderImage } from "@/components/preloader/Preloader";
import PreloaderGate from "@/components/preloader/PreloaderGate";
import { getCatalogEvents } from "@/lib/services/events";

// Los eventos se leen por request: van detrás de <Suspense> para que el navbar y el preloader se pinten al instante.
async function CatalogWithEvents() {
  // El cliente de Supabase lee la hora (Date.now) al revisar la sesión: esto marca la parte como
  // dinámica para que Next no intente prerenderizarla con un valor que cambia en cada request.
  await connection();
  return <Catalog festivals={await getCatalogEvents()} />;
}

/**
 * Fotos de los primeros 5 eventos con imagen, para las cartas del preloader. Se pasa como promesa
 * (sin await): el preloader empieza a animarse de inmediato y las fotos aparecen al llegar.
 * Si la consulta falla, el preloader sigue con sus ilustraciones.
 */
async function getPreloaderImages(): Promise<PreloaderImage[]> {
  await connection();
  try {
    const events = await getCatalogEvents();
    return events.flatMap((e) => (e.image ? [{ src: e.image, name: e.name }] : [])).slice(0, 5); // 4 cartas de foto + la 5ª (si no hay, ticket)
  } catch {
    return [];
  }
}

function CatalogFallback() {
  return <main className="flex-1 bg-slate-50" aria-busy="true" aria-label="Cargando eventos" />;
}

export default function Home() {
  return (
    <PreloaderGate userLinks={<NavUserLinks />} account={<NavAccount />} images={getPreloaderImages()}>
      <Suspense fallback={<CatalogFallback />}>
        <CatalogWithEvents />
      </Suspense>
    </PreloaderGate>
  );
}
