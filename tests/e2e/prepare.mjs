// Prepara el Supabase LOCAL antes de compilar y levantar la app para los e2e
// (lo ejecuta el webServer de playwright.config.ts, antes de `next build`).
// Aplica supabase/schema.sql y espera a que la API lo exponga. Las variables E2E_* las pone
// playwright.config.ts a partir de tests/supabaseLocal.ts, que ya comprobó que son locales;
// aquí se vuelve a comprobar por si alguien ejecuta este archivo a mano.
import { readFileSync } from "node:fs";
import pg from "pg";

const { E2E_DB_URL: dbUrl, NEXT_PUBLIC_SUPABASE_URL: apiUrl, SUPABASE_SECRET_KEY: serviceKey } = process.env;
if (!dbUrl || !apiUrl || !serviceKey) {
  throw new Error("Faltan E2E_DB_URL, NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY: ejecuta los e2e con `npm run test:e2e`.");
}
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
for (const value of [dbUrl, apiUrl]) {
  const host = new URL(value).hostname;
  if (!LOCAL_HOSTS.has(host)) throw new Error(`Los e2e solo corren contra un Supabase local; "${host}" no lo es.`);
}

const schema = readFileSync(new URL("../../supabase/schema.sql", import.meta.url), "utf8");
const client = new pg.Client({ connectionString: dbUrl });
await client.connect();
try {
  await client.query(schema);
  await client.query("notify pgrst, 'reload schema'");
} finally {
  await client.end();
}

// La API (PostgREST) recarga el esquema en segundo plano: se espera a ver la última tabla.
const deadline = Date.now() + 30_000;
for (;;) {
  const res = await fetch(`${apiUrl}/rest/v1/waitlist?select=event_id&limit=1`, { headers: { apikey: serviceKey } }).catch(() => null);
  if (res?.ok) break;
  if (Date.now() > deadline) throw new Error("La API de Supabase no expuso el esquema a tiempo.");
  await new Promise((r) => setTimeout(r, 500));
}
console.log("[e2e] Esquema aplicado en el Supabase local.");
