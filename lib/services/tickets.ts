import "server-only";

import { requireRole } from "@/lib/auth";
import { checkIncidentPhoto, storedIncidentPhoto } from "@/lib/cloudinary";
import { clockOf } from "@/lib/dates";
import { formatWhen } from "@/lib/services/events";
import { daysUntil, entryClosedReason, lookupVariants } from "@/lib/services/ticketRules";
import { readTicketQr, ticketQrHash, ticketQrPayload } from "@/lib/ticketQr";
import { fetchAll } from "@/lib/supabase/fetchAll";
import { createClient } from "@/lib/supabase/server";
import type { Locale } from "@/lib/i18n";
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

export { daysUntil, entryClosedReason };

export type TicketCapacity = { live: boolean; current: number; max: number; gates: number };

/** Boletos del usuario en sesión; fechas y horas en `locale`. */
export async function getMyTickets(locale: Locale = "es") {
  const user = await requireRole("user", "staff", "admin");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("tickets")
    .select(
      "code, pass, zone, status, holder_name, holder_doc, gate:gates(name, zone, terminal), event:events(id, name, venue, city, status, starts_on, ends_on, start_time, end_time, capacity, user_cancellable)",
    )
    .eq("owner_id", user.id);
  if (error) throw new Error(`No se pudieron cargar tus boletos: ${error.message}`);

  const tickets: MyTicket[] = (data satisfies MyTicketRow[])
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
        dates: formatWhen(r.event.starts_on, r.event.ends_on, r.event.start_time, r.event.end_time, locale),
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
export async function getMyTicket(code: string, locale: Locale = "es"): Promise<TicketFile | null> {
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

  const r = data satisfies {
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
      dates: formatWhen(r.event.starts_on, r.event.ends_on, r.event.start_time, r.event.end_time, locale),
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

  const code = (byCode.data satisfies TicketRow[])[0];
  if (code) return code;
  // Una persona puede tener varios boletos del mismo evento: primero uno sin usar.
  const rank: Record<AttendeeStatus, number> = { Confirmado: 0, Ingresado: 1, Cancelado: 2 };
  return (byDoc.data satisfies TicketRow[]).sort((a, b) => rank[a.status] - rank[b.status])[0] ?? null;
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
  // Cast: ticket_id nunca es null aquí (filtro .in("ticket_id", …)), pero el tipo de la columna lo admite.
  for (const r of (data ?? []) as unknown as { ticket_id: string; scanned_at: string; gate: { name: string } | null }[]) {
    if (!out.has(r.ticket_id)) out.set(r.ticket_id, { time: clockOf(r.scanned_at).slice(0, 5), gate: r.gate?.name ?? "otra puerta" });
  }
  return out;
}

type GateEvent = {
  validation_paused: boolean;
  status: EventStatus;
  starts_on: string;
  ends_on: string;
  start_time: string | null;
  end_time: string | null;
};

/** La puerta se borró. Es definitivo: una lectura en cola para ella no se podrá registrar nunca. */
export class GateNotFoundError extends Error {
  constructor() {
    super("La puerta seleccionada ya no existe.");
    this.name = "GateNotFoundError";
  }
}

async function getGate(supabase: Awaited<ReturnType<typeof createClient>>, gateId: string) {
  const { data, error } = await supabase
    .from("gates")
    .select("id, event_id, event:events(validation_paused, status, starts_on, ends_on, start_time, end_time)")
    .eq("id", gateId)
    .maybeSingle();
  if (error) throw new Error(`No se pudo cargar la puerta: ${error.message}`);
  if (!data) throw new GateNotFoundError();
  const row = data satisfies { id: string; event_id: string; event: GateEvent | null };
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

  // Cast: access_logs.method es text con check en la base; aquí es la unión "qr" | "manual".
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
 * `offline`: lectura hecha sin conexión que se sincroniza ahora, con su hora real (`scannedAt`).
 */
export async function validateAtGate(
  gateId: string,
  input: string,
  method: "qr" | "manual",
  offline?: { scannedAt?: Date },
): Promise<ScanRecord> {
  const user = await requireRole("staff", "admin");
  const supabase = await createClient();
  const gate = await getGate(supabase, gateId);

  // Validación pausada por el admin, o evento cerrado: no se busca ni se registra nada.
  // Una lectura sin conexión sí se registra aunque ahora esté en pausa: la persona ya entró (o no), y
  // si no se registrara su boleto seguiría "Confirmado" y podría volver a usarse al reanudar.
  // Con el evento cerrado la base ya no acepta lecturas del staff (RLS): se devuelve "closed" sin registrar.
  if ((gate.paused && !offline) || gate.closed) {
    const now = new Date();
    return {
      id: -now.getTime(),
      status: "invalid",
      reason: gate.paused ? "paused" : "closed",
      detail: gate.closed ?? undefined,
      input: input.trim(),
      method,
      time: clockOf(now),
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
      ...(offline?.scannedAt ? { scanned_at: offline.scannedAt.toISOString() } : {}),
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

/**
 * Respuesta del servidor a una lectura sin conexión que se sincroniza: registrada (`record`), o rechazada
 * de forma definitiva (`rejected`: el evento ya cerró o la puerta ya no existe), que no vale la pena reintentar.
 * Un fallo pasajero (sin red, base caída) no se devuelve: la acción lanza y la lectura sigue en cola.
 */
export type SyncResult = { record: ScanRecord } | { rejected: string };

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
    tickets: (rows satisfies Omit<TicketRow, "id">[]).map((t) => ({ ...toTicket(t), status: t.status, qrHash: ticketQrHash(t.code) })),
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
  const uploaded = Array.isArray(input?.photos) ? input.photos : [];
  // Solo fotos subidas a nuestra carpeta de Cloudinary; se guardan sin la firma de entrega (ver storedIncidentPhoto).
  const photos = uploaded.map((p) => (typeof p === "string" ? storedIncidentPhoto(p) : null));
  if (!type) throw new Error("Elige el tipo de incidencia.");
  if (!URGENCIES.includes(input?.urgency)) throw new Error("Urgencia inválida.");
  if (photos.length > MAX_PHOTOS || !photos.every((p): p is string => p !== null)) throw new Error("Las fotos adjuntas no son válidas.");
  // Peso real en Cloudinary (el límite del navegador se puede saltar). Si Cloudinary no responde se acepta:
  // en la puerta importa más no perder el reporte que verificar la foto.
  const checks = await Promise.all(photos.map(checkIncidentPhoto));
  if (checks.includes("too_big")) throw new Error("Una de las fotos supera el máximo de 5 MB.");
  if (checks.includes("missing")) throw new Error("Las fotos adjuntas no son válidas.");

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
