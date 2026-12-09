import "server-only";

/**
 * Filas por página. Supabase (PostgREST) corta cada respuesta en "Max rows" (1000 por defecto,
 * en Project Settings → API) aunque la consulta pida más con .limit(): sin paginar, un listado
 * grande sale incompleto sin ningún error. No subir este valor por encima de ese ajuste.
 */
export const PAGE_SIZE = 1000;

type PageResult<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/**
 * Trae TODAS las filas de una consulta, página por página.
 * `page(from, to)` debe armar la consulta desde cero en cada llamada y terminar en `.range(from, to)`,
 * con un orden total (p. ej. desempatar por id): si no, una fila puede repetirse o saltarse entre páginas.
 */
export async function fetchAll<T>(page: (from: number, to: number) => PageResult<T>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}
