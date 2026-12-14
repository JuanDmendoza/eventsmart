import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";
import { requireRole } from "@/lib/auth";
import { incidentPhotoViewUrl } from "@/lib/cloudinary";
import { SELECTED_EVENT_COOKIE } from "@/lib/services/admin-constants";
import { passTier } from "@/lib/passes";
import { fetchAll } from "@/lib/supabase/fetchAll";
import { createClient } from "@/lib/supabase/server";
import type { Attendee, AttendeeStatus, EventStatus, IncidentUrgency, PassType, ValidationStatus } from "@/lib/types";

/* =========================================================
   Datos del panel de administración (Supabase).
   Todas las funciones exigen rol admin; RLS lo vuelve a comprobar en la base.
   ========================================================= */

/** Zona horaria en la que se muestran y agrupan las horas de ingreso. */
const TZ = "America/Bogota";

// ---------- Utilidades de fecha ----------

const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** Fecha y hora local (TZ) de un timestamp ISO. */
function localParts(iso: string) {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), time: `${p.hour}:${p.minute}:${p.second}` };
}

const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const MONTHS_LONG = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

/** "24 Oct 2026, 14:15" */
function formatIssued(iso: string) {
  const { day, time } = localParts(iso);
  const [y, m, d] = day.split("-").map(Number);
  return `${String(d).padStart(2, "0")} ${MONTHS[m - 1]} ${y}, ${time.slice(0, 5)}`;
}

/** "24 Octubre 2026" */
export function formatDayLong(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS_LONG[m - 1]} ${y}`;
}

const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;

// ---------- Evento seleccionado ----------

export type AdminEvent = {
  id: string;
  slug: string;
  name: string;
  status: EventStatus;
  capacity: number;
  validation_paused: boolean;
  starts_on: string;
  ends_on: string;
  venue: string;
};

/** Eventos para el selector del panel: en curso primero, luego próximos, al final los finalizados. */
export const getEventOptions = cache(async (): Promise<AdminEvent[]> => {
  await requireRole("admin");
  const supabase = await createClient();
  const { data, error } = await supabase.from("events").select("id, slug, name, status, capacity, validation_paused, starts_on, ends_on, venue").order("starts_on");
  if (error) throw new Error(`No se pudieron cargar los eventos: ${error.message}`);

  const rank: Record<EventStatus, number> = { live: 0, selling: 1, upcoming: 2, done: 3 };
  return (data as AdminEvent[]).sort((a, b) => rank[a.status] - rank[b.status]);
});

/** Evento elegido en el selector (cookie), o el más relevante (en curso → en venta → próximo → finalizado). */
export const getSelectedEvent = cache(async (): Promise<AdminEvent | null> => {
  const [events, store] = await Promise.all([getEventOptions(), cookies()]);
  const slug = store.get(SELECTED_EVENT_COOKIE)?.value;
  return events.find((e) => e.slug === slug) ?? events[0] ?? null;
});

// ---------- Aforo ----------

export type EventCapacity = { max: number; reserved: number; checkedIn: number };

export async function getEventCapacity(event: AdminEvent): Promise<EventCapacity> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("event_stats").select("reserved, checked_in").eq("event_id", event.id).maybeSingle();
  if (error) throw new Error(`No se pudo cargar el aforo: ${error.message}`);
  return { max: event.capacity, reserved: Number(data?.reserved ?? 0), checkedIn: Number(data?.checked_in ?? 0) };
}

// ---------- Registro de accesos ----------

type LogRow = {
  id: number;
  input: string;
  method: "qr" | "manual";
  result: ValidationStatus;
  scanned_at: string;
  gate_id: string | null;
  ticket: { code: string; holder_name: string; holder_doc: string; qr_hash: string } | null;
  gate: { name: string; zone: string; terminal: string | null } | null;
  staff: { full_name: string } | null;
};

export type AccessLog = {
  id: number;
  result: ValidationStatus;
  method: "qr" | "manual";
  input: string;
  at: string; // ISO
  day: string; // YYYY-MM-DD local
  hour: number;
  time: string; // HH:MM:SS local
  gateId: string | null;
  gateName: string;
  gateZone: string;
  terminal: string | null;
  operator: string;
  ticketCode: string | null;
  holder: string | null;
  doc: string | null;
  qrShort: string | null;
};

/** Accesos del evento, del más reciente al más antiguo. */
const getAccessLogs = cache(async (eventId: string): Promise<AccessLog[]> => {
  await requireRole("admin");
  const supabase = await createClient();
  // Todas las lecturas (paginadas): el primer ingreso de cada boleto y los totales dependen de verlas todas.
  const data = await fetchAll((from, to) =>
    supabase
      .from("access_logs")
      .select(
        "id, input, method, result, scanned_at, gate_id, ticket:tickets(code, holder_name, holder_doc, qr_hash), gate:gates(name, zone, terminal), staff:profiles(full_name)",
      )
      .eq("event_id", eventId)
      .order("scanned_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to),
  ).catch((err: Error) => {
    throw new Error(`No se pudo cargar el registro de accesos: ${err.message}`);
  });

  // Cast: access_logs.method es text con check en la base; aquí es la unión "qr" | "manual".
  return (data as unknown as LogRow[]).map((r) => {
    const local = localParts(r.scanned_at);
    return {
      id: r.id,
      result: r.result,
      method: r.method,
      input: r.input,
      at: r.scanned_at,
      ...local,
      gateId: r.gate_id,
      gateName: r.gate?.name ?? "Puerta sin asignar",
      gateZone: r.gate?.zone ?? "",
      terminal: r.gate?.terminal ?? null,
      operator: r.staff?.full_name ?? "Operador desconocido",
      ticketCode: r.ticket?.code ?? null,
      holder: r.ticket?.holder_name ?? null,
      doc: r.ticket?.holder_doc ?? null,
      qrShort: r.ticket ? r.ticket.qr_hash.slice(0, 4).toUpperCase() : null,
    };
  });
});

/** Ingresos válidos por hora de un día, rellenando las horas vacías entre la primera y la última. */
function hourlyCounts(logs: AccessLog[], day: string) {
  const valid = logs.filter((l) => l.result === "valid" && l.day === day);
  if (valid.length === 0) return [];
  const byHour = new Map<number, number>();
  for (const l of valid) byHour.set(l.hour, (byHour.get(l.hour) ?? 0) + 1);
  const hours = [...byHour.keys()];
  const out: { hour: number; label: string; value: number }[] = [];
  for (let h = Math.min(...hours); h <= Math.max(...hours); h++) out.push({ hour: h, label: hh(h), value: byHour.get(h) ?? 0 });
  return out;
}

/** Días (más reciente primero) en los que hubo ingresos válidos. */
function daysWithEntries(logs: AccessLog[]) {
  return [...new Set(logs.filter((l) => l.result === "valid").map((l) => l.day))].sort().reverse();
}

// ---------- Dashboard ----------

export type FlowPoint = { label: string; value: number; trend: number };

export type RecentCheckin = { id: number; name: string; doc: string; gate: string; operator: string; time: string };

export async function getDashboard(event: AdminEvent) {
  const [capacity, logs] = await Promise.all([getEventCapacity(event), getAccessLogs(event.id)]);

  const day = daysWithEntries(logs)[0] ?? null;
  const counts = day ? hourlyCounts(logs, day) : [];
  // "Tendencia" = promedio móvil de 3 horas, para suavizar picos sueltos.
  const flow: FlowPoint[] = counts.map((c, i) => {
    const win = counts.slice(Math.max(0, i - 1), i + 2);
    return { label: c.label, value: c.value, trend: Math.round(win.reduce((s, w) => s + w.value, 0) / win.length) };
  });

  const valid = logs.filter((l) => l.result === "valid");
  const recent: RecentCheckin[] = valid.slice(0, 8).map((l) => ({
    id: l.id,
    name: l.holder ?? l.input,
    doc: l.doc ?? "—",
    gate: l.gateZone ? `${l.gateName} • ${l.gateZone}` : l.gateName,
    operator: l.operator,
    time: l.time,
  }));

  return {
    capacity,
    alerts: logs.filter((l) => l.result !== "valid").length,
    flow,
    flowDay: day,
    recent,
    totalCheckins: valid.length,
  };
}

// ---------- Asistentes ----------


type TicketRow = {
  code: string;
  qr_hash: string;
  holder_name: string;
  holder_doc: string;
  pass: PassType;
  zone: string;
  adult: boolean;
  status: AttendeeStatus;
  issued_at: string;
  gate: { name: string; zone: string } | null;
  owner: { email: string | null } | null;
};

export async function getAttendees(event: AdminEvent) {
  await requireRole("admin");
  const supabase = await createClient();
  const [tickets, capacity] = await Promise.all([
    fetchAll((from, to) =>
      supabase
        .from("tickets")
        .select("code, qr_hash, holder_name, holder_doc, pass, zone, adult, status, issued_at, gate:gates(name, zone), owner:profiles(email)")
        .eq("event_id", event.id)
        .order("issued_at", { ascending: false })
        .order("code")
        .range(from, to),
    ).catch((err: Error) => {
      throw new Error(`No se pudieron cargar los asistentes: ${err.message}`);
    }),
    getEventCapacity(event),
  ]);

  const rows = tickets satisfies TicketRow[];
  const attendees: Attendee[] = rows.map((t) => ({
    code: t.code,
    hash: `SHA-256 #${t.qr_hash.slice(0, 4).toUpperCase()}`,
    name: t.holder_name,
    doc: t.holder_doc,
    access: passTier(t.pass),
    issued: formatIssued(t.issued_at),
    status: t.status,
    pass: t.pass,
    zone: t.zone,
    gate: t.gate ? `${t.gate.name} · ${t.gate.zone}` : null,
    adult: t.adult,
    ownerEmail: t.owner?.email ?? null,
  }));

  const count = (s: AttendeeStatus) => rows.filter((t) => t.status === s).length;
  const totals = { all: rows.length, pending: count("Confirmado"), checkedIn: count("Ingresado"), cancelled: count("Cancelado") };

  return { attendees, totals, capacity };
}

/** Pases definidos para el evento (para sugerirlos al emitir un boleto desde el panel). */
export async function getEventPasses(event: AdminEvent): Promise<{ pass: string; zone: string }[]> {
  await requireRole("admin");
  const supabase = await createClient();
  const { data, error } = await supabase.from("event_passes").select("pass, zone, position, price").eq("event_id", event.id);
  if (error) throw new Error(`No se pudieron cargar los pases: ${error.message}`);
  return ((data ?? []) as { pass: string; zone: string; position: number; price: number }[])
    .sort((a, b) => a.position - b.position || a.price - b.price)
    .map(({ pass, zone }) => ({ pass, zone }));
}

// ---------- Accesos en vivo ----------

export type GateStatus = {
  id: string;
  name: string;
  zone: string;
  terminal: string | null;
  operator: string | null;
  scans: number;
  rejected: number;
  share: number; // % de los ingresos válidos del evento
  lastScan: string | null; // HH:MM:SS
};

export type Validation =
  | { kind: "ok"; id: number; name: string; gate: string; qr: string; terminal: string; time: string }
  | { kind: "alert"; id: number; title: string; gate: string; ticket: string; detail: string; time: string };

export type AdminIncident = {
  id: number;
  type: string;
  urgency: IncidentUrgency;
  notes: string;
  photos: string[];
  gate: string;
  staff: string;
  /** "24 Oct 2026, 19:41" */
  at: string;
  resolved: boolean;
};

type IncidentRow = {
  id: number;
  type: string;
  urgency: IncidentUrgency;
  notes: string;
  photos: string[];
  resolved: boolean;
  created_at: string;
  gate: { name: string } | null;
  staff: { full_name: string } | null;
};

const INCIDENT_LIMIT = 30;

export async function getLiveAccess(event: AdminEvent) {
  await requireRole("admin");
  const supabase = await createClient();
  const [gatesRes, capacity, logs, incidentsRes] = await Promise.all([
    supabase.from("gates").select("id, name, zone, terminal").eq("event_id", event.id).order("name"),
    getEventCapacity(event),
    getAccessLogs(event.id),
    supabase
      .from("incidents")
      .select("id, type, urgency, notes, photos, resolved, created_at, gate:gates(name), staff:profiles(full_name)")
      .eq("event_id", event.id)
      .order("resolved")
      .order("created_at", { ascending: false })
      .limit(INCIDENT_LIMIT),
  ]);
  if (gatesRes.error) throw new Error(`No se pudieron cargar las puertas: ${gatesRes.error.message}`);
  // Sin la tabla incidents (schema.sql sin aplicar) el monitoreo sigue funcionando; solo falta esa sección.
  if (incidentsRes.error) console.error(`[admin] No se pudieron cargar las incidencias: ${incidentsRes.error.message}`);
  // Cast: incidents.urgency es text con check en la base; aquí es la unión IncidentUrgency.
  const incidents: AdminIncident[] = ((incidentsRes.data ?? []) as unknown as IncidentRow[]).map((r) => ({
    id: r.id,
    type: r.type,
    urgency: r.urgency,
    notes: r.notes,
    // Enlaces firmados que caducan: las fotos de evidencia no son públicas (ver incidentPhotoViewUrl).
    photos: (r.photos ?? []).map(incidentPhotoViewUrl).filter((u): u is string => u !== null),
    gate: r.gate?.name ?? "Puerta eliminada",
    staff: r.staff?.full_name ?? "Operador desconocido",
    at: formatIssued(r.created_at),
    resolved: r.resolved,
  }));

  const validTotal = logs.filter((l) => l.result === "valid").length;

  const gates: GateStatus[] = (gatesRes.data as { id: string; name: string; zone: string; terminal: string | null }[]).map((g) => {
    const mine = logs.filter((l) => l.gateId === g.id);
    const scans = mine.filter((l) => l.result === "valid").length;
    return {
      ...g,
      operator: mine[0]?.operator ?? null,
      scans,
      rejected: mine.length - scans,
      share: validTotal ? Math.round((scans / validTotal) * 100) : 0,
      lastScan: mine[0]?.time ?? null,
    };
  });

  // Primer ingreso válido de cada boleto, para explicar los reingresos.
  const firstEntry = new Map<string, AccessLog>();
  for (const l of logs) if (l.result === "valid" && l.ticketCode) firstEntry.set(l.ticketCode, l); // logs van desc: queda el más antiguo

  const validations: Validation[] = logs.slice(0, 50).map((l) => {
    const gate = l.gateZone ? `${l.gateName} - ${l.gateZone}` : l.gateName;
    if (l.result === "valid") {
      return {
        kind: "ok",
        id: l.id,
        name: l.holder ?? l.input,
        gate,
        qr: l.method === "manual" ? "Ingreso manual" : `QR SHA-256 #${l.qrShort ?? "----"}`,
        terminal: l.terminal ? `Terminal ${l.terminal.replace("#", "")}` : l.operator,
        time: l.time,
      };
    }
    if (l.result === "used") {
      const first = l.ticketCode ? firstEntry.get(l.ticketCode) : undefined;
      return {
        kind: "alert",
        id: l.id,
        title: "Intento de reingreso (Boleto ya utilizado)",
        gate: l.gateName,
        ticket: `Boleto #${l.ticketCode ?? l.input}`,
        detail: first ? `Primer ingreso: ${first.time.slice(0, 5)} hrs en ${first.gateName}` : "Boleto ya registrado como ingresado",
        time: l.time,
      };
    }
    return {
      kind: "alert",
      id: l.id,
      title: "Código inválido (no existe en el sistema)",
      gate: l.gateName,
      ticket: `Entrada "${l.input}"`,
      detail: `${l.method === "manual" ? "Digitado" : "Escaneado"} por ${l.operator}`,
      time: l.time,
    };
  });

  return {
    capacity,
    gates,
    validations,
    incidents,
    counts: { all: logs.length, ok: validTotal, alert: logs.length - validTotal },
  };
}

// ---------- Reportes ----------

export type AuditRow = { range: string; perGate: number[]; cumulative: number; cumulativePct: number; perMin: number };

export async function getReport(event: AdminEvent, requestedDay?: string) {
  const [capacity, logs, gatesRes] = await Promise.all([
    getEventCapacity(event),
    getAccessLogs(event.id),
    createClient().then((s) => s.from("gates").select("id, name").eq("event_id", event.id).order("name")),
  ]);
  if (gatesRes.error) throw new Error(`No se pudieron cargar las puertas: ${gatesRes.error.message}`);
  const gates = gatesRes.data as { id: string; name: string }[];

  const days = daysWithEntries(logs);
  const day = days.find((d) => d === requestedDay) ?? days[0] ?? null;
  const hourly = day ? hourlyCounts(logs, day) : [];
  const peak = hourly.reduce<(typeof hourly)[number] | null>((best, h) => (!best || h.value > best.value ? h : best), null);

  // Acumulado: ingresos válidos de días anteriores + los de este día hora a hora.
  const valid = logs.filter((l) => l.result === "valid");
  let cumulative = day ? valid.filter((l) => l.day < day).length : 0;
  const audit: AuditRow[] = hourly.map((h) => {
    const inHour = valid.filter((l) => l.day === day && l.hour === h.hour);
    cumulative += inHour.length;
    return {
      range: `${hh(h.hour)} - ${hh(h.hour + 1)}`,
      perGate: gates.map((g) => inHour.filter((l) => l.gateId === g.id).length),
      cumulative,
      cumulativePct: capacity.reserved ? Math.round((cumulative / capacity.reserved) * 1000) / 10 : 0,
      perMin: Math.round((inHour.length / 60) * 10) / 10,
    };
  });

  return {
    capacity,
    days,
    day,
    hourly: hourly.map(({ label, value }) => ({ label, value })),
    peak: peak ? { range: `${hh(peak.hour)} – ${hh(peak.hour + 1)}`, value: peak.value } : null,
    gates: gates.map((g) => g.name),
    audit,
  };
}

// ---------- Puertas ----------

export type AdminGate = { id: string; name: string; zone: string; terminal: string | null; tickets: number; scans: number };

/** Puertas del evento con cuántos boletos tienen asignados y cuántas lecturas registran. */
export async function getGates(event: AdminEvent): Promise<AdminGate[]> {
  await requireRole("admin");
  const supabase = await createClient();
  const [gates, tickets, logs] = await Promise.all([
    supabase.from("gates").select("id, name, zone, terminal").eq("event_id", event.id),
    fetchAll((from, to) =>
      supabase.from("tickets").select("gate_id").eq("event_id", event.id).not("gate_id", "is", null).order("id").range(from, to),
    ),
    getAccessLogs(event.id),
  ]);
  if (gates.error) throw new Error(`No se pudieron cargar las puertas: ${gates.error.message}`);
  const count = (ids: (string | null)[]) => ids.reduce((m, id) => (id ? m.set(id, (m.get(id) ?? 0) + 1) : m), new Map<string, number>());
  const byTickets = count((tickets as { gate_id: string | null }[]).map((t) => t.gate_id));
  const byScans = count(logs.map((l) => l.gateId));
  return (gates.data as Omit<AdminGate, "tickets" | "scans">[])
    .map((g) => ({ ...g, tickets: byTickets.get(g.id) ?? 0, scans: byScans.get(g.id) ?? 0 }))
    .sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }));
}

// ---------- Exportaciones ----------

export type RosterRow = {
  code: string;
  holder: string;
  doc: string;
  pass: PassType;
  zone: string;
  adult: boolean;
  status: AttendeeStatus;
  issuedAt: Date;
  assignedGate: string;
  ownerEmail: string;
  /** Primer ingreso válido, si ya entró. */
  entryAt: Date | null;
  entryGate: string;
  entryOperator: string;
  entryMethod: string;
};

/** Padrón completo del evento: todos los boletos con su primer ingreso (o la ausencia). */
export async function getRoster(event: AdminEvent): Promise<RosterRow[]> {
  await requireRole("admin");
  const supabase = await createClient();
  const [tickets, logs] = await Promise.all([
    fetchAll((from, to) =>
      supabase
        .from("tickets")
        .select("code, holder_name, holder_doc, pass, zone, adult, status, issued_at, gate:gates(name), owner:profiles(email)")
        .eq("event_id", event.id)
        .order("holder_name")
        .order("code")
        .range(from, to),
    ).catch((err: Error) => {
      throw new Error(`No se pudo cargar el padrón: ${err.message}`);
    }),
    getAccessLogs(event.id),
  ]);

  // Los accesos vienen del más reciente al más antiguo: el último que se guarda es el primer ingreso.
  const firstEntry = new Map<string, AccessLog>();
  for (const l of logs) if (l.result === "valid" && l.ticketCode) firstEntry.set(l.ticketCode, l);

  type Row = Omit<TicketRow, "qr_hash" | "gate"> & { gate: { name: string } | null };
  return (tickets satisfies Row[]).map((t) => {
    const e = firstEntry.get(t.code);
    return {
      code: t.code,
      holder: t.holder_name,
      doc: t.holder_doc,
      pass: t.pass,
      zone: t.zone,
      adult: t.adult,
      status: t.status,
      issuedAt: new Date(t.issued_at),
      assignedGate: t.gate?.name ?? "",
      ownerEmail: t.owner?.email ?? "",
      entryAt: e ? new Date(e.at) : null,
      entryGate: e?.gateName ?? "",
      entryOperator: e?.operator ?? "",
      entryMethod: e ? (e.method === "qr" ? "QR" : "Manual") : "",
    };
  });
}

/** Todas las lecturas válidas del evento, de la más reciente a la más antigua. */
export async function getCheckins(event: AdminEvent) {
  await requireRole("admin");
  const logs = await getAccessLogs(event.id);
  return logs.filter((l) => l.result === "valid");
}

// ---------- Mensajes de contacto ----------

export type ContactMessage = {
  id: number;
  name: string;
  email: string;
  topic: string;
  ticketCode: string | null;
  message: string;
  handled: boolean;
  at: string;
  hasAccount: boolean;
};

export async function getContactMessages(): Promise<ContactMessage[]> {
  await requireRole("admin");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contact_messages")
    .select("id, name, email, topic, ticket_code, message, handled, created_at, user_id")
    .order("handled")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(`No se pudieron cargar los mensajes: ${error.message}`);
  return (data as { id: number; name: string; email: string; topic: string; ticket_code: string | null; message: string; handled: boolean; created_at: string; user_id: string | null }[]).map((m) => ({
    id: m.id,
    name: m.name,
    email: m.email,
    topic: m.topic,
    ticketCode: m.ticket_code,
    message: m.message,
    handled: m.handled,
    at: formatIssued(m.created_at),
    hasAccount: Boolean(m.user_id),
  }));
}
