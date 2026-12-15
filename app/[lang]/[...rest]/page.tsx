import { notFound } from "next/navigation";

/**
 * Cualquier URL sin página en esta zona muestra el not-found.tsx más cercano. Hace falta porque la app
 * tiene varios layouts raíz (app/[lang], app/admin, app/staff) y ninguno en app/: sin esta ruta, una URL
 * inexistente no tendría un layout donde mostrar el 404.
 */
export default function CatchAll() {
  notFound();
}
