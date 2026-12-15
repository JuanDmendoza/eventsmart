"use client";

import { Ticket } from "@/lib/models";
import { clock } from "@/lib/models/text";
import { normalize } from "@/lib/text";
import type { OfflineManifest, OfflineTicket, SyncResult } from "@/lib/services/tickets";
import type { ScanRecord } from "@/lib/types";

/* =========================================================
   Modo sin conexión del puesto de control.
   - El dispositivo guarda los boletos del evento de su puerta
     (localStorage), con el hash del QR de cada uno, nunca el QR.
   - Si la validación en línea falla, se valida contra esa copia
     y la lectura queda en cola con su hora real.
   - Al volver la conexión, la cola se envía en orden y el servidor
     decide de nuevo: si otra puerta ya había dejado entrar a ese
     boleto, la lectura queda como reingreso ("conflicto"). Una
     pausa posterior no la frena; si el evento ya cerró, no se puede
     registrar y se avisa al operador.
   Riesgo aceptado: dos puertas sin conexión pueden dejar entrar
   el mismo boleto; se detecta al sincronizar.
   ========================================================= */

export type { OfflineManifest };

/** Una lectura hecha sin conexión, pendiente de enviar al servidor. */
export type QueuedScan = {
  localId: number;
  input: string;
  method: "qr" | "manual";
  at: number;
  /** Resultado sin conexión y código del boleto (si se reconoció), para detectar conflictos al sincronizar. */
  status: ScanRecord["status"];
  code?: string;
};

const MANIFEST_KEY = (gateId: string) => `eventsmart:offline:manifest:${gateId}`;
const QUEUE_KEY = (gateId: string) => `eventsmart:offline:queue:${gateId}`;
/** Una copia más vieja que esto no se usa (y se borra): los boletos pudieron cambiar mucho. */
export const MANIFEST_MAX_AGE_MS = 24 * 3_600_000;

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // Sin espacio o almacenamiento bloqueado: el modo sin conexión no estará disponible.
    return false;
  }
}

export function loadManifest(gateId: string): OfflineManifest | null {
  const m = read<OfflineManifest>(MANIFEST_KEY(gateId));
  if (!m || m.gateId !== gateId) return null;
  if (Date.now() - m.generatedAt > MANIFEST_MAX_AGE_MS) {
    localStorage.removeItem(MANIFEST_KEY(gateId));
    return null;
  }
  return m;
}

/**
 * Guarda una copia nueva de los boletos. Los que este dispositivo ya dejó entrar sin conexión y aún
 * no sincronizó se conservan como "Ingresado", para no dejarlos entrar dos veces.
 */
export function saveManifest(manifest: OfflineManifest) {
  const admitted = new Set(loadQueue(manifest.gateId).flatMap((q) => (q.status === "valid" && q.code ? [q.code] : [])));
  for (const t of manifest.tickets) if (t.status === "Confirmado" && admitted.has(t.code)) t.status = "Ingresado";
  return write(MANIFEST_KEY(manifest.gateId), manifest);
}

export const loadQueue = (gateId: string) => read<QueuedScan[]>(QUEUE_KEY(gateId)) ?? [];
export const saveQueue = (gateId: string, queue: QueuedScan[]) => {
  if (queue.length === 0) localStorage.removeItem(QUEUE_KEY(gateId));
  else write(QUEUE_KEY(gateId), queue);
};

export type DrainResult = {
  /** Lecturas que dejaron entrar sin conexión y el servidor no aceptó como ingreso (p. ej. ya entró por otra puerta). */
  conflicts: number;
  /** Lecturas que dejaron entrar sin conexión y no se pudieron registrar (el evento ya cerró o la puerta ya no existe). */
  unrecorded: number;
  /** false si se detuvo porque el servidor no respondió: lo que falta sigue en cola. */
  done: boolean;
};

/**
 * Envía en orden las lecturas en cola, quitando cada una de la cola en cuanto el servidor responde.
 * - Si `send` lanza (sin señal, servidor caído), se detiene: esa lectura y las siguientes se reintentan después.
 * - Si el servidor la rechaza de forma definitiva, sale de la cola igual: reintentarla no cambiaría nada
 *   y bloquearía las que vienen detrás. Si había dejado entrar a alguien, cuenta en `unrecorded`.
 */
export async function drainQueue(
  gateId: string,
  send: (item: QueuedScan) => Promise<SyncResult>,
  onProgress?: (pending: number) => void,
): Promise<DrainResult> {
  const queue = loadQueue(gateId);
  const result: DrainResult = { conflicts: 0, unrecorded: 0, done: false };
  while (queue.length > 0) {
    const item = queue[0];
    let res: SyncResult;
    try {
      res = await send(item);
    } catch {
      return result;
    }
    if (item.status === "valid") {
      if ("rejected" in res) result.unrecorded++;
      else if (res.record.status !== "valid") result.conflicts++;
    }
    queue.shift();
    saveQueue(gateId, queue);
    onProgress?.(queue.length);
  }
  result.done = true;
  return result;
}

/** Contenido de un QR de EventSmart en su forma canónica (como lo firma el servidor), o null si no lo es. */
function canonicalQr(input: string): string | null {
  const raw = input.trim();
  if (!raw.toUpperCase().startsWith(Ticket.QR_PREFIX)) return null;
  const body = raw.slice(Ticket.QR_PREFIX.length);
  const dot = body.lastIndexOf(".");
  if (dot <= 0) return "";
  return `${Ticket.QR_PREFIX}${body.slice(0, dot).toUpperCase()}.${body.slice(dot + 1).toLowerCase()}`;
}

async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Lo tecleado (código o documento) corresponde a este boleto. */
function matchesOffline(t: OfflineTicket, input: string) {
  const key = normalize(input);
  return Boolean(key) && (normalize(t.code) === key || normalize(t.doc) === key);
}

const RANK: Record<OfflineTicket["status"], number> = { Confirmado: 0, Ingresado: 1, Cancelado: 2 };

/**
 * Valida contra la copia local. Devuelve la lectura (con `offline: true`) y, si dejó entrar a alguien,
 * marca el boleto como ingresado en la copia. Mismas reglas que validateAtGate en el servidor.
 */
export async function validateOffline(
  manifest: OfflineManifest,
  input: string,
  method: "qr" | "manual",
  localId: number,
): Promise<{ record: ScanRecord & { offline: true }; manifest: OfflineManifest }> {
  const now = new Date();
  const base = { id: localId, input: input.trim(), method, time: clock(now), at: now.getTime(), offline: true as const };

  if (manifest.paused) return { record: { ...base, status: "invalid", reason: "paused" }, manifest };
  if (manifest.closed) return { record: { ...base, status: "invalid", reason: "closed", detail: manifest.closed }, manifest };

  const qr = canonicalQr(input);
  let ticket: OfflineTicket | undefined;
  if (qr !== null) {
    // QR de EventSmart: vale solo si su hash está en la lista (firma auténtica y boleto de este evento).
    const hash = qr ? await sha256Hex(qr) : "";
    ticket = manifest.tickets.find((t) => t.qrHash === hash);
    if (!ticket) return { record: { ...base, status: "invalid", reason: "forged" }, manifest };
  } else if (method === "qr") {
    // La cámara solo acepta QR de EventSmart (igual que en línea).
    return { record: { ...base, status: "invalid", reason: "forged" }, manifest };
  } else {
    // Código o documento: una persona puede tener varios boletos; primero uno sin usar.
    ticket = manifest.tickets.filter((t) => matchesOffline(t, input)).sort((a, b) => RANK[a.status] - RANK[b.status])[0];
  }

  if (!ticket) return { record: { ...base, status: "invalid" }, manifest };
  const { status: ticketStatus, qrHash: _hash, ...data } = ticket;
  void _hash;
  if (ticketStatus === "Cancelado") return { record: { ...base, status: "invalid", reason: "cancelled", ticket: data }, manifest };
  if (ticketStatus === "Ingresado") return { record: { ...base, status: "used", ticket: data }, manifest };

  const next: OfflineManifest = {
    ...manifest,
    tickets: manifest.tickets.map((t) => (t === ticket ? { ...t, status: "Ingresado" } : t)),
  };
  return { record: { ...base, status: "valid", ticket: data }, manifest: next };
}
