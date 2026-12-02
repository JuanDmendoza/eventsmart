"use client";

import { useCallback, useEffect, useState } from "react";
import { TicketValidator, clock } from "@/lib/models";
import type { ScanRecord, StaffStation, StationOccupancy, Ticket } from "@/lib/types";
import { findTicket, loadStation, validateTicket } from "../actions";

/* =========================================================
   Estado del puesto de control. Cada lectura se valida y se
   registra en Supabase (access_logs); aquí solo se guarda el
   historial de la puerta para mostrarlo. Las incidencias del
   turno viven en memoria del dispositivo.
   ========================================================= */

export type Status = ScanRecord["status"];

export type Validation = ScanRecord & {
  /** Tiempo de respuesta en ms (solo en lecturas de este dispositivo). */
  ms?: number;
};

export type Incident = {
  id: number;
  type: string;
  urgency: "Baja" | "Media" | "Alta" | "Crítica";
  notes: string;
  time: string;
};

let nextLocalId = -1;

/** El componente que lo usa debe montarse con `key={station.gateId}`: al cambiar de puerta el estado arranca limpio. */
export function useValidator(station: StaffStation) {
  const { gateId } = station;
  const [history, setHistory] = useState<Validation[]>([]);
  const [occupancy, setOccupancy] = useState<StationOccupancy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);

  useEffect(() => {
    let alive = true;
    loadStation(gateId)
      .then((d) => {
        if (!alive) return;
        // Lo leído mientras cargaba va primero; se evita duplicar si ya vino en la carga.
        setHistory((h) => [...h, ...d.history.filter((x) => !h.some((y) => y.id === x.id))]);
        setOccupancy(d.occupancy);
      })
      .catch(() => alive && setLoadError("No se pudo cargar el historial de la puerta."));
    return () => {
      alive = false;
    };
  }, [gateId]);

  const validate = useCallback(
    async (input: string, method: Validation["method"]): Promise<Validation> => {
      const start = performance.now();
      try {
        const r = await validateTicket(gateId, input, method);
        const result: Validation = { ...r, ms: Math.max(1, Math.round(performance.now() - start)) };
        setHistory((h) => [result, ...h]);
        if (result.status === "valid") setOccupancy((o) => o && { ...o, checkedIn: o.checkedIn + 1 });
        return result;
      } catch {
        // Sin conexión o error del servidor: no se registra nada; se avisa para validar de nuevo.
        const now = new Date();
        return { id: nextLocalId--, status: "invalid", reason: "error", input: input.trim(), method, time: clock(now), at: now.getTime() };
      }
    },
    [gateId],
  );

  const lookup = useCallback((input: string): Promise<Ticket | null> => findTicket(gateId, input), [gateId]);

  const reportIncident = useCallback((i: Omit<Incident, "id" | "time">) => {
    setIncidents((list) => [{ ...i, id: nextLocalId--, time: clock() }, ...list]);
  }, []);

  // Los errores de conexión no son lecturas: no se guardan en el historial ni cuentan.
  const stats = TicketValidator.stats(history);

  return { station, history, occupancy, loadError, validate, lookup, incidents, reportIncident, stats };
}

/* ---------- Feedback físico: vibración + tono ---------- */

let audio: AudioContext | null = null;

export function feedback(status: Status) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(status === "valid" ? 80 : [120, 80, 120, 80, 120]);
  }
  try {
    audio ??= new AudioContext();
    const tones = status === "valid" ? [[880, 0, 0.12]] : status === "used" ? [[440, 0, 0.15], [440, 0.2, 0.15]] : [[220, 0, 0.35]];
    for (const [freq, delay, dur] of tones) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = freq;
      osc.type = status === "valid" ? "sine" : "square";
      gain.gain.value = 0.08;
      osc.connect(gain).connect(audio.destination);
      const t = audio.currentTime + delay;
      osc.start(t);
      osc.stop(t + dur);
    }
  } catch {
    // Sin audio disponible: solo vibración / visual
  }
}
