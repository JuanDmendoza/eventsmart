import "server-only";

import { requireRole } from "@/lib/auth";
import { incidentPhotoPublicId } from "@/lib/cloudinary";
import { Ticket as TicketModel } from "@/lib/models";
import { formatWhen } from "@/lib/services/events";
import { readTicketQr, ticketQrHash, ticketQrPayload } from "@/lib/ticketQr";
import { fetchAll } from "@/lib/supabase/fetchAll";
import { createClient } from "@/lib/supabase/server";
import type {
  AttendeeStatus,
  EventStatus,
  IncidentReport,
  IncidentUrgency,
  MyTicket,
  PassType,
  ScanRecord,
  StaffStation,
  StationOccupancy,
  Ticket,
  ValidationStatus,
} from "@/lib/types";

/* =========================================================
   Boletos y validación en puerta (Supabase).
   - Cliente: sus boletos (RLS solo le deja ver los propios).
   - Staff: validar en una puerta, con registro en access_logs.
   ========================================================= */

const TZ = "America/Bogota";

const clockFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** "19:41:50" en hora de Colombia. */
const clockOf = (iso: string) => clockFmt.format(new Date(iso));

/** Fecha de hoy "YYYY-MM-DD" en Colombia. */
const todayLocal = () => dayFmt.format(new Date());

const STATUS_RANK: Record<EventStatus, number> = { live: 0, selling: 1, upcoming: 2, done: 3 };

type GateRef = { name: string; zone: string; terminal?: string | null } | null;

const gateLabel = (g: GateRef) => (g ? `${g.name} · ${g.zone}` : null);

// ---------- Cliente: Mis boletos ----------

type MyTicketRow = {
  code: string;
  pass: PassType;
  zone: string;
  status: AttendeeStatus;
  holder_name: string;
  holder_doc: string;
  gate: { name: string; zone: string; terminal: string | null } | null;
  event: {
    id: string;
    name: string;
    venue: string;
    city: string | null;
    status: EventStatus;
    starts_on: string;
    ends_on: string;
    start_time: string | null;
    end_time: string | null;
    capacity: number;
    user_cancellable: boolean;
  };
};

export type TicketCapacity = { live: boolean; current: number; max: number; gates: number };

/** Días que faltan (en Colombia) para una fecha "YYYY-MM-DD"; negativo si ya pasó. */
export function daysUntil(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const [ty, tm, td] = todayLocal().split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86_400_000);
}

export async function getMyTickets() {
  const user = await requireRole("user", "staff", "admin");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("tickets")
    .select(
      "code, pass, zone, status, holder_name, holder_doc, gate:gates(name, zone, terminal), event:events(id, name, venue, city, status, starts_on, ends_on, start_time, end_time, capacity, user_cancellable)",
    )
    .eq("owner_id", user.id);
  if (error) throw new Error(`No se pudieron cargar tus boletos: ${error.message}`);

  const tickets: MyTicket[] = (data as unknown as MyTicketRow[])
    .filter((r) => r.event)
    .map((r) => ({
      code: r.code,
      qr: ticketQrPayload(r.code),
      pass: r.pass,
      zone: r.zone,
      status: r.status,
      holder: r.holder_name,
      doc: r.holder_doc,
      gate: gateLabel(r.gate),
      terminal: r.gate?.terminal ?? null,
      event: {
        id: r.event.id,
        name: r.event.name,
        venue: r.event.venue,
        city: r.event.city,
        status: r.event.status,
        startsOn: r.event.starts_on,
        dates: formatWhen(r.event.starts_on, r.event.ends_on, r.event.start_time, r.event.end_time),
        capacity: r.event.capacity,
      },
      // Mismas reglas que public.cancel_my_ticket (la base vuelve a comprobarlas).
      cancellable:
        r.status === "Confirmado" &&
        r.event.user_cancellable &&
        r.event.status !== "live" &&
        r.event.status !== "done" &&
        daysUntil(r.event.starts_on) > 0,
      // Mismas reglas que public.transfer_my_ticket.
      transferable:
        r.status === "Confirmado" && r.event.status !== "live" && r.event.status !== "done" && daysUntil(r.event.starts_on) > 0,
    }));

  const isActive = (t: MyTicket) => t.event.status !== "done" && t.status !== "Cancelado";
  // Activos: en curso primero, luego por fecha. Pasados: del más reciente al más antiguo.
  const active = tickets
    .filter(isActive)
    .sort((a, b) => STATUS_RANK[a.event.status] - STATUS_RANK[b.event.status] || a.event.startsOn.localeCompare(b.event.startsOn));
  const past = tickets.filter((t) => !isActive(t)).sort((a, b) => b.event.startsOn.localeCompare(a.event.startsOn));

  const featured = active[0] ?? null;
  let capacity: TicketCapacity | null = null;
  if (featured) {
    const [stats, gates] = await Promise.all([
      supabase.from("event_stats").select("reserved, checked_in").eq("event_id", featured.event.id).maybeSingle(),
      supabase.from("gates").select("id", { count: "exact", head: true }).eq("event_id", featured.event.id),
    ]);
    const live = featured.event.status === "live";
    capacity = {
      live,
      // En curso: personas dentro. Antes del evento: boletos vendidos.
      current: Number((live ? stats.data?.checked_in : stats.data?.reserved) ?? 0),
      max: featured.event.capacity,
      gates: gates.count ?? 0,
    };
  }

  return { user, active, past, featured, capacity };
}

export type TicketFile = {
  code: string;
  /** Contenido firmado del QR (ver lib/ticketQr.ts). */
  qr: string;
  pass: PassType;
  zone: string;
  status: AttendeeStatus;
  holder: string;
  doc: string;
  adult: boolean;
  gate: string | null;
  event: {
    name: string;
    slug: string;
    venue: string;
    city: string | null;
    startsOn: string;
    endsOn: string;
    /** "HH:MM:SS" (hora de Colombia) o null si el evento no tiene hora. */
    startTime: string | null;
    endTime: string | null;
    /** Fechas y hora: "24 - 26 Octubre, 2026 · 8:00 p. m. – 2:00 a. m." */
    dates: string;
  };
};

/** Un boleto del usuario en sesión (solo los suyos, también para staff/admin), o null. */
export async function getMyTicket(code: string): Promise<TicketFile | null> {
  const user = await requireRole("user", "staff", "admin");
  if (!/^[A-Z0-9-]{1,40}$/.test(code)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tickets")
    .select("code, pass, zone, status, holder_name, holder_doc, adult, gate:gates(name, zone), event:events(name, slug, venue, city, starts_on, ends_on, start_time, end_time)")
    .eq("code", code)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (error) throw new Error(`No se pudo cargar el boleto: ${error.message}`);
  if (!data) return null;

  const r = data as unknown as {
    code: string;
    pass: PassType;
    zone: string;
    status: AttendeeStatus;
    holder_name: string;
    holder_doc: string;
    adult: boolean;
    gate: GateRef;
    event: {
      name: string;
      slug: string;
      venue: string;
      city: string | null;
      starts_on: string;
      ends_on: string;
      start_time: string | null;
      end_time: string | null;
    } | null;
  };
  if (!r.event) return null;
  return {
    code: r.code,
    qr: ticketQrPayload(r.code),
    pass: r.pass,
    zone: r.zone,
    status: r.status,
    holder: r.holder_name,
    doc: r.holder_doc,
    adult: r.adult,
    gate: gateLabel(r.gate),
    event: {
      name: r.event.name,
      slug: r.event.slug,
      venue: r.event.venue,
      city: r.event.city,
      startsOn: r.event.starts_on,
      endsOn: r.event.ends_on,
      startTime: r.event.start_time,
      endTime: r.event.end_time,
      dates: formatWhen(r.event.starts_on, r.event.ends_on, r.event.start_time, r.event.end_time),
    },
  };
}

// ---------- Staff: puestos de control ----------

type EventWithGates = {
  id: string;
  name: string;
  status: EventStatus;
  starts_on: string;
  gates: { id: string; name: string; zone: string; terminal: string | null }[];
};

/** Operador en sesión y las puertas de los eventos que no han finalizado. */
export async function getStaffContext() {
  const user = await requireRole("staff", "admin");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("events")
    .select("id, name, status, starts_on, gates(id, name, zone, terminal)")
    .neq("status", "done")
    .order("starts_on");
  if (error) throw new Error(`No se pudieron cargar las puertas: ${error.message}`);

  const stations: StaffStation[] = (data as EventWithGates[])
    .sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status])
    .flatMap((e) =>
      [...e.gates]
        .sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }))
        .map((g) => ({
          gateId: g.id,
          gateName: g.name,
          zone: g.zone,
          terminal: g.terminal,
          eventId: e.id,
          eventName: e.name,
          eventStatus: e.status,
        })),
    );

  return {
    operator: { name: user.name, initials: user.initials, role: user.role === "admin" ? "Administrador" : "Staff de acceso" },
    stations,
  };
}

type TicketRow = {
  id: string;
  code: string;
  holder_name: string;
  holder_doc: string;
  pass: PassType;
  zone: string;
  adult: boolean;
  status: AttendeeStatus;
  gate: GateRef;
};

const TICKET_COLS = "id, code, holder_name, holder_doc, pass, zone, adult, status, gate:gates(name, zone)";

const toTicket = (t: Omit<TicketRow, "id" | "status">): Ticket => ({
  code: t.code,
  holder: t.holder_name,
  doc: t.holder_doc,
  pass: t.pass,
  zone: t.zone,
  gate: gateLabel(t.gate) ?? "",
  adult: t.adult,
});

/** Variantes con las que puede estar guardado lo leído: "TKT-99214", "4892104K", "4892104-K", "4.892.104-K". */
function lookupVariants(input: string) {
  const raw = input.trim().toUpperCase();
  const stripped = raw.startsWith(TicketModel.QR_PREFIX) ? raw.slice(TicketModel.QR_PREFIX.length) : raw;
  const key = TicketModel.keyFromInput(input);
  if (!key || key.length > 40) return [];
  const out = new Set([key]);
  if (/^[A-Z0-9.\-]{1,40}$/.test(stripped)) out.add(stripped);
  if (key.length >= 2) {
    out.add(`${key.slice(0, -1)}-${key.slice(-1)}`);
    out.add(`${key.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}-${key.slice(-1)}`);
  }
  return [...out];
}

/** Boleto del evento que corresponde a un QR, un código o un documento. El código tiene prioridad. */
async function findEventTicket(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string, input: string) {
  const variants = lookupVariants(input);
  if (variants.length === 0) return null;

  const [byCode, byDoc] = await Promise.all([
    supabase.from("tickets").select(TICKET_COLS).eq("event_id", eventId).in("code", variants).limit(1),
    supabase.from("tickets").select(TICKET_COLS).eq("event_id", eventId).in("holder_doc", variants),
  ]);
  if (byCode.error) throw new Error(byCode.error.message);
  if (byDoc.error) throw new Error(byDoc.error.message);

  const code = (byCode.data as unknown as TicketRow[])[0];
  if (code) return code;
  // Una persona puede tener varios boletos del mismo evento: primero uno sin usar.
  const rank: Record<AttendeeStatus, number> = { Confirmado: 0, Ingresado: 1, Cancelado: 2 };
  return (byDoc.data as unknown as TicketRow[]).sort((a, b) => rank[a.status] - rank[b.status])[0] ?? null;
}

/** Primer ingreso válido de cada boleto (hora y puerta). */
async function firstUses(supabase: Awaited<ReturnType<typeof createClient>>, ticketIds: string[]) {
  const out = new Map<string, { time: string; gate: string }>();
  if (ticketIds.length === 0) return out;
  const { data } = await supabase
    .from("access_logs")
    .select("ticket_id, scanned_at, gate:gates(name)")
    .in("ticket_id", ticketIds)
    .eq("result", "valid")
    .order("scanned_at", { ascending: true });
  for (const r of (data ?? []) as unknown as { ticket_id: string; scanned_at: string; gate: { name: string } | null }[]) {
    if (!out.has(r.ticket_id)) out.set(r.ticket_id, { time: clockOf(r.scanned_at).slice(0, 5), gate: r.gate?.name ?? "otra puerta" });
  }
  return out;
}

type GateEvent = { validation_paused: boolean; status: EventStatus; starts_on: string; ends_on: string };

const dayLabel = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("es-CO", { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(Date.UTC(y, m - 1, d)));
};

/**
 * Si hoy se puede dejar entrar a este evento; si no, el motivo para el staff.
 * Se admiten ingresos del primer al último día del evento (hora de Colombia), o cuando el admin
 * lo marcó "en curso". Así un boleto no se "quema" escaneándolo en la puerta de un evento futuro.
 * Mismas reglas que public.guard_staff_ticket_update (la base las vuelve a comprobar).
 */
export function entryClosedReason(e: Pick<GateEvent, "status" | "starts_on" | "ends_on">): string | null {
  if (e.status === "done") return "El evento ya finalizó: no se registran ingresos.";
  if (e.status === "live") return null;
  const today = todayLocal();
  if (today < e.starts_on) return `El evento empieza el ${dayLabel(e.starts_on)}: los ingresos se habilitan ese día.`;
  if (today > e.ends_on) return "El evento ya terminó: no se registran ingresos.";
  return null;
}

async function getGate(supabase: Awaited<ReturnType<typeof createClient>>, gateId: string) {
  const { data, error } = await supabase
    .from("gates")
    .select("id, event_id, event:events(validation_paused, status, starts_on, ends_on)")
    .eq("id", gateId)
    .maybeSingle();
  if (error) throw new Error(`No se pudo cargar la puerta: ${error.message}`);
  if (!data) throw new Error("La puerta seleccionada ya no existe.");
  const row = data as unknown as { id: string; event_id: string; event: GateEvent | null };
  return {
    id: row.id,
    event_id: row.event_id,
    paused: Boolean(row.event?.validation_paused),
    closed: row.event ? entryClosedReason(row.event) : "El evento ya no existe.",
  };
}

/** Horas hacia atrás que cuenta como "este turno" en la lista de incidencias del staff. */
const SHIFT_HOURS = 12;

type IncidentRow = { id: number; type: string; urgency: IncidentUrgency; notes: string; photos: string[]; created_at: string };

const toIncident = (r: IncidentRow): IncidentReport => ({
  id: r.id,
  type: r.type,
  urgency: r.urgency,
  notes: r.notes,
  photos: r.photos ?? [],
  time: clockOf(r.created_at),
});

/** Incidencias que el operador reportó en esta puerta durante el turno. */
async function shiftIncidents(supabase: Awaited<ReturnType<typeof createClient>>, gateId: string, staffId: string) {
  const since = new Date(Date.now() - SHIFT_HOURS * 3_600_000).toISOString();
  const { data } = await supabase
    .from("incidents")
    .select("id, type, urgency, notes, photos, created_at")
    .eq("gate_id", gateId)
    .eq("staff_id", staffId)
    .gte("created_at", since)
    .order("created_at", { ascending: false });
  return ((data ?? []) as IncidentRow[]).map(toIncident);
}

async function getOccupancy(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string): Promise<StationOccupancy> {
  const { data } = await supabase.from("event_stats").select("capacity, reserved, checked_in").eq("event_id", eventId).maybeSingle();
  return { capacity: Number(data?.capacity ?? 0), reserved: Number(data?.reserved ?? 0), checkedIn: Number(data?.checked_in ?? 0) };
}

const HISTORY_LIMIT = 50;

type LogRow = {
  id: number;
  input: string;
  method: "qr" | "manual";
  result: ValidationStatus;
  scanned_at: string;
  ticket_id: string | null;
  ticket: (Omit<TicketRow, "id"> & { status: AttendeeStatus }) | null;
};

/** Últimas lecturas de la puerta y el aforo del evento. */
export async function getStationData(gateId: string) {
  const user = await requireRole("staff", "admin");
  const supabase = await createClient();
  const gate = await getGate(supabase, gateId);

  const [logs, occupancy, incidents] = await Promise.all([
    supabase
      .from("access_logs")
      .select(`id, input, method, result, scanned_at, ticket_id, ticket:tickets(${TICKET_COLS})`)
      .eq("gate_id", gateId)
      .order("scanned_at", { ascending: false })
      .limit(HISTORY_LIMIT),
    getOccupancy(supabase, gate.event_id),
    shiftIncidents(supabase, gateId, user.id),
  ]);
  if (logs.error) throw new Error(`No se pudo cargar el historial: ${logs.error.message}`);

  const rows = logs.data as unknown as LogRow[];
  const used = await firstUses(supabase, [...new Set(rows.filter((r) => r.result === "used" && r.ticket_id).map((r) => r.ticket_id!))]);

  const history: ScanRecord[] = rows.map((r) => ({
    id: r.id,
    status: r.result,
    reason:
      r.result !== "invalid"
        ? undefined
        : r.ticket?.status === "Cancelado"
          ? "cancelled"
          : !r.ticket && (readTicketQr(r.input).kind === "forged" || (r.method === "qr" && readTicketQr(r.input).kind === "plain"))
            ? "forged"
            : undefined,
    input: r.input,
    method: r.method,
    time: clockOf(r.scanned_at),
    at: new Date(r.scanned_at).getTime(),
    ticket: r.ticket ? toTicket(r.ticket) : undefined,
    firstUse: r.ticket_id ? used.get(r.ticket_id) : undefined,
  }));

  return { history, occupancy, incidents, paused: gate.paused, closed: gate.closed };
}

/** Busca un boleto del evento de la puerta sin registrar el ingreso (vista previa del ingreso manual). */
export async function lookupTicket(gateId: string, input: string): Promise<Ticket | null> {
  await requireRole("staff", "admin");
  const supabase = await createClient();
  const gate = await getGate(supabase, gateId);
  const qr = readTicketQr(input);
  if (qr.kind === "forged") return null;
  const t = await findEventTicket(supabase, gate.event_id, qr.kind === "signed" ? qr.code : input);
  return t ? toTicket(t) : null;
}

/**
 * Valida una lectura en la puerta y la deja registrada en access_logs.
 * El paso Confirmado → Ingresado es condicional, así dos puertas que leen el mismo QR
 * a la vez no pueden dejar entrar a las dos personas.
 */
export async function validateAtGate(gateId: string, input: string, method: "qr" | "manual", scannedAt?: Date): Promise<ScanRecord> {
  const user = await requireRole("staff", "admin");
  const supabase = await createClient();
  const gate = await getGate(supabase, gateId);

  // Validación pausada por el admin, o evento fuera de su fecha: no se busca ni se registra nada.
  if (gate.paused || gate.closed) {
    const now = new Date();
    return {
      id: -now.getTime(),
      status: "invalid",
      reason: gate.paused ? "paused" : "closed",
      detail: gate.closed ?? undefined,
      input: input.trim(),
      method,
      time: clockOf(now.toISOString()),
      at: now.getTime(),
    };
  }

  // Un QR de EventSmart solo vale con firma válida; la cámara solo acepta QR de EventSmart.
  // Lo tecleado (código o documento) se busca tal cual: el staff ve el titular y su documento.
  const qr = readTicketQr(input);
  const forged = qr.kind === "forged" || (qr.kind === "plain" && method === "qr");
  const ticket = forged ? null : await findEventTicket(supabase, gate.event_id, qr.kind === "signed" ? qr.code : input);

  let status: ValidationStatus;
  let reason: ScanRecord["reason"];
  if (forged) {
    status = "invalid";
    reason = "forged";
  } else if (!ticket) status = "invalid";
  else if (ticket.status === "Cancelado") {
    status = "invalid";
    reason = "cancelled";
  } else if (ticket.status === "Ingresado") status = "used";
  else {
    const { data: updated, error } = await supabase
      .from("tickets")
      .update({ status: "Ingresado" })
      .eq("id", ticket.id)
      .eq("status", "Confirmado")
      .select("id");
    if (error) throw new Error(`No se pudo registrar el ingreso: ${error.message}`);
    status = updated.length > 0 ? "valid" : "used";
  }

  const { data: log, error: logError } = await supabase
    .from("access_logs")
    .insert({
      ticket_id: ticket?.id ?? null,
      event_id: gate.event_id,
      gate_id: gate.id,
      staff_id: user.id,
      input: input.trim().slice(0, 200),
      method,
      result: status,
      // Lectura hecha sin conexión que se sincroniza ahora: conserva su hora real
      // (la base solo la acepta si es de las últimas 12 horas; ver stamp_access_log).
      ...(scannedAt ? { scanned_at: scannedAt.toISOString() } : {}),
    })
    .select("id, scanned_at")
    .single();
  if (logError) throw new Error(`No se pudo guardar la lectura: ${logError.message}`);

  const firstUse = status === "used" && ticket ? (await firstUses(supabase, [ticket.id])).get(ticket.id) : undefined;

  return {
    id: log.id,
    status,
    reason,
    input: input.trim(),
    method,
    time: clockOf(log.scanned_at),
    at: new Date(log.scanned_at).getTime(),
    ticket: ticket ? toTicket(ticket) : undefined,
    firstUse,
  };
}

// ---------- Staff: modo sin conexión ----------

/** Boleto tal como lo guarda el dispositivo del staff para validar sin conexión. */
export type OfflineTicket = Ticket & {
  status: AttendeeStatus;
  /** SHA-256 (hex) del contenido completo de su QR firmado: permite reconocer un QR auténtico sin la clave. */
  qrHash: string;
};

export type OfflineManifest = {
  gateId: string;
  eventId: string;
  paused: boolean;
  closed: string | null;
  /** Cuándo se generó (ms). */
  generatedAt: number;
  tickets: OfflineTicket[];
};

/**
 * Datos para validar en esta puerta si se cae la conexión: los boletos del evento con su estado y el
 * hash de su QR (nunca el QR ni la clave con que se firma). RLS solo deja al staff leer boletos de
 * eventos que hoy admiten ingresos, así que fuera de fecha la lista llega vacía.
 */
export async function getOfflineManifest(gateId: string): Promise<OfflineManifest> {
  await requireRole("staff", "admin");
  const supabase = await createClient();
  const gate = await getGate(supabase, gateId);
  const rows = gate.closed
    ? []
    : await fetchAll((from, to) =>
        supabase
          .from("tickets")
          .select("code, holder_name, holder_doc, pass, zone, adult, status, gate:gates(name, zone)")
          .eq("event_id", gate.event_id)
          .order("code")
          .range(from, to),
      );

  return {
    gateId: gate.id,
    eventId: gate.event_id,
    paused: gate.paused,
    closed: gate.closed,
    generatedAt: Date.now(),
    tickets: (rows as unknown as Omit<TicketRow, "id">[]).map((t) => ({ ...toTicket(t), status: t.status, qrHash: ticketQrHash(t.code) })),
  };
}

// ---------- Staff: incidencias ----------

const URGENCIES: IncidentUrgency[] = ["Baja", "Media", "Alta", "Crítica"];
const MAX_PHOTOS = 3;

export type IncidentInput = { type: string; urgency: IncidentUrgency; notes: string; photos: string[] };

/** Registra una incidencia en la puerta, a nombre del operador en sesión. */
export async function reportIncident(gateId: string, input: IncidentInput): Promise<IncidentReport> {
  const user = await requireRole("staff", "admin");
  const type = String(input?.type ?? "").trim().slice(0, 80);
  const notes = String(input?.notes ?? "").trim().slice(0, 1000);
  const photos = Array.isArray(input?.photos) ? input.photos : [];
  if (!type) throw new Error("Elige el tipo de incidencia.");
  if (!URGENCIES.includes(input?.urgency)) throw new Error("Urgencia inválida.");
  // Solo fotos subidas a nuestra carpeta de Cloudinary.
  if (photos.length > MAX_PHOTOS || photos.some((p) => !incidentPhotoPublicId(p))) throw new Error("Las fotos adjuntas no son válidas.");

  const supabase = await createClient();
  const gate = await getGate(supabase, gateId);
  const { data, error } = await supabase
    .from("incidents")
    .insert({ event_id: gate.event_id, gate_id: gate.id, staff_id: user.id, type, urgency: input.urgency, notes, photos })
    .select("id, type, urgency, notes, photos, created_at")
    .single();
  if (error) throw new Error(`No se pudo registrar la incidencia: ${error.message}`);
  return toIncident(data as IncidentRow);
}
