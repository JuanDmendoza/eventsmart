/* =========================================================
   Límite de frecuencia en memoria (ventana deslizante).
   Vive en el proceso del servidor: con varias instancias cada una
   lleva su cuenta, así que es un freno contra abusos de una sesión,
   no un tope exacto. Los límites que deben ser exactos van en la base.
   ========================================================= */

/** Crea un limitador: `take(key)` devuelve true si `key` aún puede hacer otra operación en la ventana. */
export function createRateLimiter(max: number, windowMs: number) {
  const hits = new Map<string, number[]>();

  return function take(key: string, now: number = Date.now()): boolean {
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      hits.set(key, recent);
      return false;
    }
    recent.push(now);
    hits.set(key, recent);
    // Limpieza ocasional de claves sin actividad reciente, para que el mapa no crezca sin tope.
    if (hits.size > 1000) {
      for (const [k, times] of hits) if (times.every((t) => now - t >= windowMs)) hits.delete(k);
    }
    return true;
  };
}
