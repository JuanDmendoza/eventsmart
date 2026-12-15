"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { TicketValidator, clock } from "@/lib/models";
import type { IncidentReport, ScanRecord, StaffStation, StationOccupancy, Ticket } from "@/lib/types";
import { uploadImage } from "@/lib/uploadImage";
import { findTicket, loadOfflineManifest, loadStation, sendIncident, signIncidentPhoto, syncOfflineScan, validateTicket } from "../actions";
import { drainQueue, loadManifest, loadQueue, saveManifest, saveQueue, validateOffline, type OfflineManifest } from "./offline";

/** Cada cuánto se renueva la copia local de boletos mientras hay conexión. */
const MANIFEST_REFRESH_MS = 5 * 60_000;
/** Cada cuánto se reintenta enviar las lecturas pendientes. */
const SYNC_RETRY_MS = 20_000;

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
  // Motivo por el que hoy no se admiten ingresos a este evento (fuera de su fecha), o null.
  const [closed, setClosed] = useState<string | null>(null);

  // ---------- Modo sin conexión (ver ./offline.ts) ----------
  const manifestRef = useRef<OfflineManifest | null>(null);
  const [manifestAt, setManifestAt] = useState<number | null>(null);
  const [online, setOnline] = useState(true);
  const [pendingSync, setPendingSync] = useState(0);
  // Lecturas que sin conexión dejaron entrar y el servidor rechazó al sincronizar (p. ej. ya ingresó por otra puerta).
  const [conflicts, setConflicts] = useState(0);
  // Ingresos hechos sin conexión que el servidor ya no pudo registrar (el evento cerró o la puerta se borró).
  const [unrecorded, setUnrecorded] = useState(0);
  const syncing = useRef(false);

  const applyManifest = useCallback((m: OfflineManifest | null) => {
    manifestRef.current = m;
    setManifestAt(m?.generatedAt ?? null);
  }, []);

  /** Descarga (o renueva) la copia local de los boletos del evento. */
  const refreshManifest = useCallback(async () => {
    try {
      const m = await loadOfflineManifest(gateId);
      saveManifest(m);
      applyManifest(loadManifest(gateId));
    } catch {
      // Sin conexión: se sigue con la copia que haya.
    }
  }, [gateId, applyManifest]);

  const reloadStation = useCallback(async () => {
    const d = await loadStation(gateId);
    setOccupancy(d.occupancy);
    setPaused(d.paused);
    setClosed(d.closed);
    return d;
  }, [gateId]);

  /** Envía en orden las lecturas hechas sin conexión (ver drainQueue). */
  const sync = useCallback(async () => {
    if (syncing.current) return;
    if (loadQueue(gateId).length === 0) return;
    syncing.current = true;
    try {
      const r = await drainQueue(gateId, (item) => syncOfflineScan(gateId, item.input, item.method, item.at), setPendingSync);
      // Se suman aunque se haya detenido a la mitad: lo ya enviado salió de la cola.
      if (r.conflicts) setConflicts((c) => c + r.conflicts);
      if (r.unrecorded) setUnrecorded((c) => c + r.unrecorded);
      if (!r.done) {
        setOnline(false);
        return;
      }
      setOnline(true);
      // El historial del servidor ya incluye lo sincronizado (con su resultado definitivo).
      try {
        const d = await reloadStation();
        setHistory(d.history);
      } catch {
        // Se vuelve a cargar con la próxima lectura o sincronización.
      }
      void refreshManifest();
    } finally {
      syncing.current = false;
    }
  }, [gateId, reloadStation, refreshManifest]);

  useEffect(() => {
    let alive = true;
    // La copia local y la cola viven en localStorage (solo en el navegador): se leen al montar.
    void Promise.resolve().then(() => {
      if (!alive) return;
      applyManifest(loadManifest(gateId));
      setPendingSync(loadQueue(gateId).length);
      void refreshManifest();
    });
    loadStation(gateId)
      .then((d) => {
        if (!alive) return;
        // Lo leído mientras cargaba va primero; se evita duplicar si ya vino en la carga.
        setHistory((h) => [...h, ...d.history.filter((x) => !h.some((y) => y.id === x.id))]);
        setOccupancy(d.occupancy);
        setIncidents((list) => [...list, ...d.incidents.filter((x) => !list.some((y) => y.id === x.id))]);
        setPaused(d.paused);
        setClosed(d.closed);
        void sync();
      })
      .catch(() => {
        if (!alive) return;
        setOnline(false);
        setLoadError("No se pudo cargar el historial de la puerta.");
      });

    const refresh = setInterval(() => void refreshManifest(), MANIFEST_REFRESH_MS);
    const retry = setInterval(() => {
      if (loadQueue(gateId).length > 0) void sync();
    }, SYNC_RETRY_MS);
    const onOnline = () => void sync();
    window.addEventListener("online", onOnline);
    return () => {
      alive = false;
      clearInterval(refresh);
      clearInterval(retry);
      window.removeEventListener("online", onOnline);
    };
  }, [gateId, refreshManifest, sync, applyManifest]);

  const validate = useCallback(
    async (input: string, method: Validation["method"]): Promise<Validation> => {
      const start = performance.now();
      try {
        const r = await validateTicket(gateId, input, method);
        const result: Validation = { ...r, ms: Math.max(1, Math.round(performance.now() - start)) };
        // Con la validación en pausa no se registró nada: no va al historial.
        setPaused(result.reason === "paused");
        setClosed(result.reason === "closed" ? (result.detail ?? "Hoy no se admiten ingresos a este evento.") : null);
        setOnline(true);
        if (loadQueue(gateId).length > 0) void sync();
        if (result.reason === "paused" || result.reason === "closed") return result;
        setHistory((h) => [result, ...h]);
        if (result.status === "valid") setOccupancy((o) => o && { ...o, checkedIn: o.checkedIn + 1 });
        return result;
      } catch {
        setOnline(false);
        const manifest = manifestRef.current;
        if (!manifest) {
          // Sin conexión y sin copia local: no se registra nada; se avisa para validar de nuevo.
          const now = new Date();
          return { id: nextLocalId--, status: "invalid", reason: "error", input: input.trim(), method, time: clock(now), at: now.getTime() };
        }
        // Sin conexión: se valida con la copia local y la lectura queda en cola para el servidor.
        const { record, manifest: next } = await validateOffline(manifest, input, method, nextLocalId--);
        const result: Validation = { ...record, ms: Math.max(1, Math.round(performance.now() - start)) };
        if (record.reason === "paused" || record.reason === "closed") return result;
        manifestRef.current = next;
        saveManifest(next);
        const queue = [...loadQueue(gateId), { localId: record.id, input: record.input, method, at: record.at, status: record.status, code: record.ticket?.code }];
        saveQueue(gateId, queue);
        setPendingSync(queue.length);
        setHistory((h) => [result, ...h]);
        if (record.status === "valid") setOccupancy((o) => o && { ...o, checkedIn: o.checkedIn + 1 });
        return result;
      }
    },
    [gateId, sync],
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

  const offline = {
    online,
    /** Cuándo se descargó la copia local de boletos (ms), o null si no hay. */
    manifestAt,
    pendingSync,
    conflicts,
    dismissConflicts: () => setConflicts(0),
    unrecorded,
    dismissUnrecorded: () => setUnrecorded(0),
  };

  return { station, history, occupancy, loadError, validate, lookup, incidents, reportIncident, stats, paused, closed, offline };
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
