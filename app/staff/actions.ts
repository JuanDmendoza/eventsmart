"use server";

import { unstable_rethrow } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { signIncidentPhotoUpload, type SignedUpload } from "@/lib/cloudinary";
import { getStationData, lookupTicket, reportIncident, validateAtGate, type IncidentInput } from "@/lib/services/tickets";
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

export async function validateTicket(gateId: string, input: string, method: "qr" | "manual") {
  checkGate(gateId);
  checkInput(input);
  if (method !== "qr" && method !== "manual") throw new Error("Método inválido.");
  return validateAtGate(gateId, input, method);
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

/** Firma la subida directa de UNA foto de evidencia a Cloudinary. */
export async function signIncidentPhoto(): Promise<SignedUpload> {
  await requireRole("staff", "admin");
  return signIncidentPhotoUpload();
}
