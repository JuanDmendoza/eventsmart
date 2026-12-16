import { execSync } from "node:child_process";

/* =========================================================
   Credenciales del Supabase LOCAL para los tests que escriben
   en la base (proyecto "db" de vitest y los e2e de Playwright).
   Salen de las variables SUPABASE_TEST_* o, si faltan, de
   `supabase status -o env` (requiere `npx supabase start`).
   Nunca de .env: esas son las claves del proyecto real.
   ========================================================= */

export type LocalSupabase = { url: string; anonKey: string; serviceKey: string; dbUrl: string };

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

function resolve(): LocalSupabase {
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
    throw new Error("`supabase status -o env` no devolvió las claves esperadas (API_URL, ANON_KEY, SERVICE_ROLE_KEY, DB_URL).");
  }
  return config;
}

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

/** Se niega a seguir si la API o la base no son locales: estos tests crean usuarios, eventos y boletos. */
export function assertLocal(config: LocalSupabase) {
  for (const [name, value] of [
    ["URL de la API", config.url],
    ["URL de la base", config.dbUrl],
  ]) {
    const host = new URL(value).hostname;
    if (!LOCAL_HOSTS.has(host)) {
      throw new Error(`Estos tests solo corren contra un Supabase local; la ${name} apunta a "${host}".`);
    }
  }
}

/** Credenciales del Supabase local, ya comprobadas. */
export function localSupabase(): LocalSupabase {
  const config = resolve();
  assertLocal(config);
  return config;
}
