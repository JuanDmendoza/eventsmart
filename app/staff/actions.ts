"use server";

import { unstable_rethrow } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { signIncidentPhotoUpload, type SignUploadResult } from "@/lib/cloudinary";
import { createRateLimiter } from "@/lib/rateLimit";
import {
  GateNotFoundError,
  getOfflineManifest,
  getStationData,
  lookupTicket,
  reportIncident,
  validateAtGate,
  type IncidentInput,
  type SyncResult,
} from "@/lib/services/tickets";
import type { IncidentReport } from "@/lib/types";

/* Acciones del puesto de control. Cada servicio vuelve a exigir rol staff/admin.
   Los argumentos llegan del navegador: se comprueban antes de tocar la base. */

function checkGate(gateId: unknown): asserts gateId is string {
  if (typeof gateId !== "string" || !gateId) throw new Error("Puerta inválida.");
}

// Solo el tipo: un QR ajeno o demasiado largo no es un error, se registra como lectura inválida.
function checkInput(input: unknown): asserts input is string {
  if (typeof input !== "string") throw new Error("Lectura inválida.");
}

export async function loadStation(gateId: string) {
  checkGate(gateId);
  return getStationData(gateId);
}

export async function findTicket(gateId: string, input: string) {
  checkGate(gateId);
  checkInput(input);
  return lookupTicket(gateId, input);
}

function checkMethod(method: unknown): asserts method is "qr" | "manual" {
  if (method !== "qr" && method !== "manual") throw new Error("Método inválido.");
}

/** Valida una lectura hecha ahora, con conexión. */
export async function validateTicket(gateId: string, input: string, method: "qr" | "manual") {
  checkGate(gateId);
  checkInput(input);
  checkMethod(method);
  return validateAtGate(gateId, input, method);
}

/** Hora máxima hacia atrás de una lectura sin conexión que se sincroniza (la base aplica el mismo tope). */
const OFFLINE_MAX_AGE_MS = 12 * 3_600_000;

/**
 * Envía una lectura hecha sin conexión. `scannedAt` (ms) es su hora real: se acepta si es de las
 * últimas 12 horas y no del futuro; si no, cuenta la hora actual.
 * Un rechazo definitivo se devuelve como dato (en producción Next oculta el mensaje de los errores
 * lanzados); cualquier otro error se lanza, y el dispositivo deja la lectura en cola para reintentar.
 */
export async function syncOfflineScan(gateId: string, input: string, method: "qr" | "manual", scannedAt: number): Promise<SyncResult> {
  checkGate(gateId);
  checkInput(input);
  checkMethod(method);
  const now = Date.now();
  const at =
    typeof scannedAt === "number" && Number.isFinite(scannedAt) && scannedAt <= now && scannedAt >= now - OFFLINE_MAX_AGE_MS
      ? new Date(scannedAt)
      : undefined;
  try {
    const record = await validateAtGate(gateId, input, method, { scannedAt: at });
    if (record.reason === "closed") return { rejected: record.detail ?? "El evento ya no admite ingresos." };
    return { record };
  } catch (err) {
    if (err instanceof GateNotFoundError) return { rejected: err.message };
    throw err;
  }
}

/** Boletos del evento de la puerta, para validar si se cae la conexión. */
export async function loadOfflineManifest(gateId: string) {
  checkGate(gateId);
  return getOfflineManifest(gateId);
}

/** Devuelve el error como dato: en producción Next oculta el mensaje de los errores lanzados. */
export async function sendIncident(gateId: string, input: IncidentInput): Promise<{ incident?: IncidentReport; error?: string }> {
  try {
    checkGate(gateId);
    return { incident: await reportIncident(gateId, input) };
  } catch (err) {
    unstable_rethrow(err);
    return { error: err instanceof Error ? err.message : "No se pudo registrar la incidencia." };
  }
}

/** Firmas de fotos por operador: 3 fotos por incidencia dan para 10 reportes por hora. */
const photoSignLimit = createRateLimiter(30, 60 * 60 * 1000);

/** Firma la subida directa de UNA foto de evidencia a Cloudinary. */
export async function signIncidentPhoto(): Promise<SignUploadResult> {
  const user = await requireRole("staff", "admin");
  if (!photoSignLimit(user.id)) return { error: "Adjuntaste muchas fotos seguidas. Reporta la incidencia sin fotos o espera un rato." };
  return signIncidentPhotoUpload();
}
