import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";
import type { TestProject } from "vitest/node";
import { localSupabase, type LocalSupabase } from "../supabaseLocal";

/* =========================================================
   Preparación de los tests de base (proyecto "db" de vitest.config.mts).
   1. Toma las credenciales del Supabase LOCAL (tests/supabaseLocal.ts) y se niega
      a seguir si la base no es local: estos tests crean usuarios y eventos.
   2. Aplica supabase/schema.sql dos veces (así también se prueba que es re-ejecutable).
   ========================================================= */

export type DbTestConfig = LocalSupabase;

declare module "vitest" {
  export interface ProvidedContext {
    db: DbTestConfig;
  }
}

export default async function setup(project: TestProject) {
  const config = localSupabase();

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
