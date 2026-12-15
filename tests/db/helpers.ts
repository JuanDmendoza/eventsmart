import { createHash, randomBytes, randomInt } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import pg from "pg";
import { afterAll, expect, inject } from "vitest";
import { todayLocal } from "@/lib/services/ticketRules";
import type { DbTestConfig } from "./globalSetup";

/* =========================================================
   Utilidades de los tests de base. Cada test crea sus propios
   usuarios y eventos (correos y slugs al azar), así los archivos
   no dependen de datos de otros ni hace falta limpiar la base.
   ========================================================= */

const cfg: DbTestConfig = inject("db");
const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } } as const;

/** Clave de servicio: salta RLS. Solo para preparar datos y comprobar resultados. */
export const service = createClient(cfg.url, cfg.serviceKey, noSession);

/** Cliente sin sesión (visitante). */
export const anon = () => createClient(cfg.url, cfg.anonKey, noSession);

let pool: pg.Pool | null = null;
/** SQL directo como `postgres` (para funciones que la API no expone, como finalize_past_events). */
export async function sql<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []) {
  pool ??= new pg.Pool({ connectionString: cfg.dbUrl, max: 2 });
  return (await pool.query<T>(text, params)).rows;
}
afterAll(async () => {
  await pool?.end();
  pool = null;
});

export const uid = () => randomBytes(4).toString("hex");

/** Documento al azar (8 dígitos): no choca con los de otros tests del mismo evento. */
export const newDoc = () => String(randomInt(10_000_000, 99_999_999));

/** Fecha "YYYY-MM-DD" en Colombia, `offset` días desde hoy. */
export function day(offset = 0) {
  const [y, m, d] = todayLocal().split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const newCode = () => `TKT-${Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;

// ---------- Usuarios ----------

export type Role = "user" | "staff" | "admin";
export type TestUser = { id: string; email: string; client: SupabaseClient };

/** Crea una cuenta confirmada con el rol indicado y devuelve un cliente con su sesión. */
export async function createUser(role: Role = "user"): Promise<TestUser> {
  const email = `test-${uid()}${uid()}@example.com`;
  const password = `Clave-${uid()}-${uid()}`;
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `Prueba ${role} ${uid()}` },
  });
  if (error) throw error;
  const id = data.user.id;
  if (role !== "user") {
    const { error: roleError } = await service.from("profiles").update({ role }).eq("id", id);
    if (roleError) throw roleError;
  }
  const client = anon();
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return { id, email, client };
}

export async function deactivate(user: TestUser) {
  const { error } = await service.from("profiles").update({ active: false, deactivated_at: new Date().toISOString() }).eq("id", user.id);
  if (error) throw error;
}

// ---------- Eventos, puertas y boletos ----------

export type PassInput = { pass: string; price: number; zone: string; capacity?: number | null };

export type EventInput = {
  status?: "live" | "selling" | "upcoming" | "done";
  starts_on?: string;
  ends_on?: string;
  start_time?: string | null;
  end_time?: string | null;
  capacity?: number;
  max_per_user?: number;
  user_cancellable?: boolean;
  validation_paused?: boolean;
  passes?: PassInput[];
};

export type TestEvent = { id: string; slug: string };

/** Evento a la venta dentro de una semana, con un pase "General", salvo lo indicado. */
export async function createEvent(input: EventInput = {}): Promise<TestEvent> {
  const { passes = [{ pass: "General", price: 50_000, zone: "Platea" }], ...fields } = input;
  const slug = `test-${uid()}${uid()}`;
  const starts = fields.starts_on ?? day(7);
  const { data, error } = await service
    .from("events")
    .insert({
      slug,
      name: `Evento ${slug}`,
      venue: "Coliseo de prueba",
      city: "Bogotá",
      status: "selling",
      capacity: 100,
      max_per_user: 4,
      user_cancellable: true,
      ...fields,
      starts_on: starts,
      ends_on: fields.ends_on ?? starts,
    })
    .select("id, slug")
    .single();
  if (error) throw error;
  if (passes.length > 0) {
    const { error: passError } = await service
      .from("event_passes")
      .insert(passes.map((p, i) => ({ event_id: data.id, pass: p.pass, price: p.price, zone: p.zone, capacity: p.capacity ?? null, position: i })));
    if (passError) throw passError;
  }
  return data;
}

export async function createGate(eventId: string) {
  const { data, error } = await service.from("gates").insert({ event_id: eventId, name: `Puerta ${uid()}`, zone: "Norte" }).select("id").single();
  if (error) throw error;
  return data.id as string;
}

export type IssueInput = { owner_id?: string | null; holder_doc?: string; status?: "Confirmado" | "Ingresado" | "Cancelado"; pass?: string };

/** Emite un boleto directo en la base (como la taquilla del admin), sin pasar por reserve_tickets. */
export async function issueTicket(eventId: string, input: IssueInput = {}) {
  const code = newCode();
  const { data, error } = await service
    .from("tickets")
    .insert({
      code,
      event_id: eventId,
      owner_id: input.owner_id ?? null,
      holder_name: "Titular de prueba",
      holder_doc: input.holder_doc ?? newDoc(),
      pass: input.pass ?? "General",
      zone: "Platea",
      status: input.status ?? "Confirmado",
      qr_hash: sha256(code),
    })
    .select("id, code")
    .single();
  if (error) throw error;
  return data as { id: string; code: string };
}

export const holder = (doc = newDoc(), name = "Titular de prueba") => ({ name, doc, adult: true });

/** Reserva con la sesión de `user` (la misma llamada que hace app/(public)/eventos/[slug]/actions.ts). */
export const reserve = (user: TestUser, eventId: string, holders: ReturnType<typeof holder>[], pass = "General") =>
  user.client.rpc("reserve_tickets", { p_event_id: eventId, p_pass: pass, p_holders: holders });

export async function ticketByCode(code: string) {
  const { data, error } = await service.from("tickets").select("*").eq("code", code).maybeSingle();
  if (error) throw error;
  return data;
}

// ---------- Aserciones ----------

type PgResult = { error: { code?: string; message: string } | null };

/** La base rechazó la operación con una regla de negocio (P0001) cuyo mensaje coincide. */
export function expectRule(result: PgResult, message: RegExp) {
  expect(result.error, "se esperaba un error de la base").not.toBeNull();
  expect(result.error!.code).toBe("P0001");
  expect(result.error!.message).toMatch(message);
}

/** La base rechazó la operación (RLS, permisos o un trigger). */
export function expectDenied(result: PgResult) {
  expect(result.error, "se esperaba que la base rechazara la operación").not.toBeNull();
}
