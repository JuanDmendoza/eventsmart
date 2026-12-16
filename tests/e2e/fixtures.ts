import { createHash, randomBytes, randomInt } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { createClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";
import { getDictionary, type Locale } from "@/lib/i18n";

/* =========================================================
   Datos y utilidades de los e2e. Cada test crea sus propios
   usuarios y eventos (correos y slugs al azar) con la clave de
   servicio del Supabase LOCAL (ver playwright.config.ts), así los
   tests corren en paralelo y no hace falta limpiar la base.
   Los textos se toman de los diccionarios de la app: si cambia
   una etiqueta, el test no se rompe por la redacción.
   ========================================================= */

const env = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`Falta ${name}: corre los e2e con \`npm run test:e2e\`.`);
  return value;
};

const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } } as const;
export const service = createClient(env("E2E_SUPABASE_URL"), env("E2E_SUPABASE_SERVICE_KEY"), noSession);

export const es = getDictionary("es");
export const en = getDictionary("en");
export const dict = (locale: Locale) => getDictionary(locale);

export const uid = () => randomBytes(4).toString("hex");
export const newDoc = () => String(randomInt(10_000_000, 99_999_999));
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => `TKT-${Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;

/** Fecha "YYYY-MM-DD" en Colombia, `offset` días desde hoy. */
export function day(offset = 0) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
}

// ---------- Usuarios ----------

export type Role = "user" | "staff" | "admin";
export type TestUser = { id: string; email: string; password: string; name: string };

/** Cuenta confirmada con el rol indicado. */
export async function createUser(role: Role = "user", locale: Locale = "es"): Promise<TestUser> {
  const email = `e2e-${uid()}${uid()}@example.com`;
  const password = `Clave-${uid()}-${uid()}`;
  const name = `Prueba ${role} ${uid()}`;
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: name, locale },
  });
  if (error) throw error;
  if (role !== "user") {
    const { error: roleError } = await service.from("profiles").update({ role }).eq("id", data.user.id);
    if (roleError) throw roleError;
  }
  return { id: data.user.id, email, password, name };
}

/** Inicia sesión por el formulario, como una persona. */
export async function login(page: Page, user: TestUser, locale: Locale = "es", next?: string) {
  const t = dict(locale);
  await page.goto(`/${locale}/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  await page.getByLabel(t.common.emailLabel, { exact: true }).fill(user.email);
  await page.getByLabel(t.auth.password, { exact: true }).fill(user.password);
  await page.getByRole("button", { name: t.auth.loginButton }).click();
  await page.waitForURL((url) => !url.pathname.endsWith("/login"));
}

// ---------- Eventos, puertas y boletos ----------

export type EventInput = {
  status?: "live" | "selling" | "upcoming" | "done";
  starts_on?: string;
  ends_on?: string;
  price?: number;
};

export type TestEvent = { id: string; slug: string; name: string };

/** Evento a la venta dentro de una semana con un pase "General", salvo lo indicado. */
export async function createEvent(input: EventInput = {}): Promise<TestEvent> {
  const slug = `e2e-${uid()}${uid()}`;
  const name = `Festival ${slug}`;
  const starts = input.starts_on ?? day(7);
  const { data, error } = await service
    .from("events")
    .insert({
      slug,
      name,
      venue: "Coliseo de prueba",
      city: "Bogotá",
      genre: "Rock",
      category: "Música",
      status: input.status ?? "selling",
      capacity: 100,
      max_per_user: 4,
      user_cancellable: true,
      starts_on: starts,
      ends_on: input.ends_on ?? starts,
      start_time: "20:00",
    })
    .select("id, slug, name")
    .single();
  if (error) throw error;
  const { error: passError } = await service
    .from("event_passes")
    .insert({ event_id: data.id, pass: "General", price: input.price ?? 50_000, zone: "Platea", capacity: null, position: 0 });
  if (passError) throw passError;
  return data;
}

export async function createGate(eventId: string) {
  const { data, error } = await service.from("gates").insert({ event_id: eventId, name: `Puerta ${uid()}`, zone: "Norte" }).select("id").single();
  if (error) throw error;
  return data.id as string;
}

/** Boleto emitido directo en la base (como la taquilla del admin). */
export async function issueTicket(eventId: string, ownerId: string | null, holderName = "Titular de prueba") {
  const code = newCode();
  const { error } = await service.from("tickets").insert({
    code,
    event_id: eventId,
    owner_id: ownerId,
    holder_name: holderName,
    holder_doc: newDoc(),
    pass: "General",
    zone: "Platea",
    status: "Confirmado",
    qr_hash: createHash("sha256").update(code).digest("hex"),
  });
  if (error) throw error;
  return code;
}

// ---------- Accesibilidad ----------

/**
 * Revisa la página con axe (WCAG 2.1 A y AA). Falla con la lista de problemas, para verlos
 * en el reporte sin abrir la traza.
 */
export async function expectAccessible(page: Page, options: { exclude?: string[] } = {}) {
  // Espera a que terminen las animaciones de entrada (opacidad, desplazamientos): a mitad de una,
  // axe mediría un contraste que la persona no llega a ver. Las infinitas (indicadores) no se esperan.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState !== "running" || a.effect?.getComputedTiming().iterations === Infinity),
  );
  let builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]);
  for (const selector of options.exclude ?? []) builder = builder.exclude(selector);
  const { violations } = await builder.analyze();
  const summary = violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.map((n) => n.target.join(" ")).join("\n  ")}`);
  expect(summary, `Problemas de accesibilidad en ${page.url()}`).toEqual([]);
}
