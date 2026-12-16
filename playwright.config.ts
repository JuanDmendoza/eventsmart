import { readdirSync, readFileSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { localSupabase } from "./tests/supabaseLocal";

/* =========================================================
   Tests end-to-end (Playwright) de los flujos críticos:
   registro e inicio de sesión, reserva, QR en Mis Boletos,
   validación en puerta, idioma y accesibilidad (axe).

   Corren contra un Supabase LOCAL (`npx supabase start`):
     npm run test:e2e
   Los tests crean usuarios, eventos y boletos, así que se niegan
   a correr si la base no es local (tests/supabaseLocal.ts).
   ========================================================= */

const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;
const supabase = localSupabase();

/**
 * Next carga .env* al compilar y al arrancar, pero no pisa variables que ya existan (aunque estén vacías).
 * Así que se vacían TODAS las claves de esos archivos: el servidor de pruebas no debe ver las claves
 * reales (SMTP, Cloudinary, Turnstile, la base de producción…). Solo se leen los nombres, no los valores.
 */
function blankEnvFileKeys(): Record<string, string> {
  const keys: Record<string, string> = {};
  for (const file of readdirSync(".").filter((f) => /^\.env(\..+)?$/.test(f) && f !== ".env.example")) {
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);
      if (m) keys[m[1]] = "";
    }
  }
  return keys;
}

const appEnv: Record<string, string> = {
  ...blankEnvFileKeys(),
  NEXT_PUBLIC_SUPABASE_URL: supabase.url,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supabase.anonKey,
  SUPABASE_SECRET_KEY: supabase.serviceKey,
  TICKET_QR_SECRET: "e2e-clave-de-prueba-para-firmar-los-qr-0123456789",
  APP_URL: BASE_URL,
  // Sin SMTP ni Turnstile: no se envían correos ni se pide captcha.
  E2E_DB_URL: supabase.dbUrl,
};

// Los tests usan la clave de servicio del Supabase local para preparar sus datos (tests/e2e/fixtures.ts).
process.env.E2E_SUPABASE_URL = supabase.url;
process.env.E2E_SUPABASE_ANON_KEY = supabase.anonKey;
process.env.E2E_SUPABASE_SERVICE_KEY = supabase.serviceKey;

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never", outputFolder: "playwright-report" }]] : "list",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: BASE_URL,
    locale: "es-CO",
    timezoneId: "America/Bogota",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Esquema en la base local → build con las claves locales → servidor de producción.
    command: `node tests/e2e/prepare.mjs && npx next build && npx next start -p ${PORT}`,
    url: `${BASE_URL}/es`,
    env: appEnv,
    timeout: 300_000,
    // Reutilizarlo solo fuera de CI y solo si ya corre en este puerto (otro `npm run test:e2e`).
    reuseExistingServer: !process.env.CI,
    stdout: "pipe",
  },
});
