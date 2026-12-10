import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";
import type { TestProject } from "vitest/node";

/* =========================================================
   Preparación de los tests de base (proyecto "db" de vitest.config.mts).
   1. Toma las credenciales del Supabase LOCAL: de las variables SUPABASE_TEST_*
      o, si faltan, de `supabase status -o env` (requiere `npx supabase start`).
   2. Se niega a seguir si la base no es local: estos tests crean usuarios y eventos.
   3. Aplica supabase/schema.sql dos veces (así también se prueba que es re-ejecutable).
   ========================================================= */

export type DbTestConfig = { url: string; anonKey: string; serviceKey: string; dbUrl: string };

declare module "vitest" {
  export interface ProvidedContext {
    db: DbTestConfig;
  }
}

function fromCli(): Record<string, string> {
  const run = (cmd: string) => execSync(`${cmd} status -o env`, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  let out: string;
  try {
    out = run("supabase");
  } catch {
    try {
      out = run("npx --yes supabase");
    } catch (err) {
      throw new Error(
        "No hay un Supabase local corriendo. Inícialo con `npx supabase start` (requiere Docker) " +
          `o define SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY, SUPABASE_TEST_SERVICE_KEY y SUPABASE_TEST_DB_URL.\n${err}`,
      );
    }
  }
  const env: Record<string, string> = {};
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^([A-Z_]+)="?(.*?)"?$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

function resolveConfig(): DbTestConfig {
  const e = process.env;
  if (e.SUPABASE_TEST_URL && e.SUPABASE_TEST_ANON_KEY && e.SUPABASE_TEST_SERVICE_KEY && e.SUPABASE_TEST_DB_URL) {
    return { url: e.SUPABASE_TEST_URL, anonKey: e.SUPABASE_TEST_ANON_KEY, serviceKey: e.SUPABASE_TEST_SERVICE_KEY, dbUrl: e.SUPABASE_TEST_DB_URL };
  }
  const cli = fromCli();
  const config = {
    url: cli.API_URL,
    anonKey: cli.ANON_KEY ?? cli.PUBLISHABLE_KEY,
    serviceKey: cli.SERVICE_ROLE_KEY ?? cli.SECRET_KEY,
    dbUrl: cli.DB_URL,
  };
  if (!config.url || !config.anonKey || !config.serviceKey || !config.dbUrl) {
    throw new Error(`\`supabase status -o env\` no devolvió las claves esperadas (API_URL, ANON_KEY, SERVICE_ROLE_KEY, DB_URL).`);
  }
  return config;
}

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

function assertLocal(config: DbTestConfig) {
  for (const [name, value] of [
    ["URL de la API", config.url],
    ["URL de la base", config.dbUrl],
  ]) {
    const host = new URL(value).hostname;
    if (!LOCAL_HOSTS.has(host)) {
      throw new Error(`Los tests de base solo corren contra un Supabase local; la ${name} apunta a "${host}".`);
    }
  }
}

export default async function setup(project: TestProject) {
  const config = resolveConfig();
  assertLocal(config);

  const schema = readFileSync(fileURLToPath(new URL("../../supabase/schema.sql", import.meta.url)), "utf8");
  const client = new pg.Client({ connectionString: config.dbUrl });
  await client.connect();
  try {
    await client.query(schema);
    await client.query(schema);
    // Que la API (PostgREST) vea las tablas y funciones nuevas.
    await client.query("notify pgrst, 'reload schema'");
  } catch (err) {
    throw new Error(`supabase/schema.sql falló al aplicarse: ${err instanceof Error ? err.message : err}`);
  } finally {
    await client.end();
  }

  await waitForApi(config);
  project.provide("db", config);
}

/** Espera a que la API exponga la última tabla del esquema (waitlist). */
async function waitForApi(config: DbTestConfig) {
  const deadline = Date.now() + 30_000;
  let last = "";
  while (Date.now() < deadline) {
    const res = await fetch(`${config.url}/rest/v1/waitlist?select=event_id&limit=1`, {
      headers: { apikey: config.serviceKey },
    }).catch((err: Error) => ({ ok: false, status: 0, text: async () => err.message }));
    if (res.ok) return;
    last = `${res.status} ${await res.text()}`;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`La API de Supabase no expuso el esquema a tiempo: ${last}`);
}
