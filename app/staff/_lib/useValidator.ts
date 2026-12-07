"use client";

import { useCallback, useEffect, useState } from "react";
import { TicketValidator, clock } from "@/lib/models";
import type { IncidentReport, ScanRecord, StaffStation, StationOccupancy, Ticket } from "@/lib/types";
import { uploadImage } from "@/lib/uploadImage";
import { findTicket, loadStation, sendIncident, signIncidentPhoto, validateTicket } from "../actions";

/* =========================================================
   Estado del puesto de control. Cada lectura se valida y se
   registra en Supabase (access_logs) y las incidencias quedan
   en la tabla incidents; aquí solo se guarda lo que se muestra.
   ========================================================= */

export type Status = ScanRecord["status"];

export type Validation = ScanRecord & {
  /** Tiempo de respuesta en ms (solo en lecturas de este dispositivo). */
  ms?: number;
};

export type Incident = IncidentReport;

export type NewIncident = { type: string; urgency: Incident["urgency"]; notes: string; files: File[] };

let nextLocalId = -1;

/** El componente que lo usa debe montarse con `key={station.gateId}`: al cambiar de puerta el estado arranca limpio. */
export function useValidator(station: StaffStation) {
  const { gateId } = station;
  const [history, setHistory] = useState<Validation[]>([]);
  const [occupancy, setOccupancy] = useState<StationOccupancy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  // Validación detenida por el admin para todo el evento.
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let alive = true;
    loadStation(gateId)
      .then((d) => {
        if (!alive) return;
        // Lo leído mientras cargaba va primero; se evita duplicar si ya vino en la carga.
        setHistory((h) => [...h, ...d.history.filter((x) => !h.some((y) => y.id === x.id))]);
        setOccupancy(d.occupancy);
        setIncidents((list) => [...list, ...d.incidents.filter((x) => !list.some((y) => y.id === x.id))]);
        setPaused(d.paused);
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
        // Con la validación en pausa no se registró nada: no va al historial.
        setPaused(result.reason === "paused");
        if (result.reason === "paused") return result;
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

  /** Sube las fotos (si hay) y registra la incidencia. Lanza un Error con mensaje legible si falla. */
  const reportIncident = useCallback(
    async ({ files, ...i }: NewIncident) => {
      let photos: string[];
      try {
        photos = await Promise.all(files.map((f) => uploadImage(f, signIncidentPhoto)));
      } catch (err) {
        throw new Error(`No se pudieron subir las fotos: ${err instanceof Error ? err.message : "error desconocido"}`);
      }
      const res = await sendIncident(gateId, { ...i, photos });
      if (!res.incident) throw new Error(res.error ?? "No se pudo registrar la incidencia.");
      const saved = res.incident;
      setIncidents((list) => [saved, ...list]);
    },
    [gateId],
  );

  // Los errores de conexión no son lecturas: no se guardan en el historial ni cuentan.
  const stats = TicketValidator.stats(history);

  return { station, history, occupancy, loadError, validate, lookup, incidents, reportIncident, stats, paused };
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
