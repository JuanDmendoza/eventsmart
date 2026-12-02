"use server";

import { getStationData, lookupTicket, validateAtGate } from "@/lib/services/tickets";

/* Acciones del puesto de control. Cada servicio vuelve a exigir rol staff/admin. */

export async function loadStation(gateId: string) {
  return getStationData(gateId);
}

export async function findTicket(gateId: string, input: string) {
  return lookupTicket(gateId, input);
}

export async function validateTicket(gateId: string, input: string, method: "qr" | "manual") {
  return validateAtGate(gateId, input, method);
}
