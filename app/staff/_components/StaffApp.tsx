"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import type { StaffStation } from "@/lib/types";
import { useValidator } from "../_lib/useValidator";
import { Logo } from "./shared";
import StaffDesktop from "./StaffDesktop";
import StaffMobile from "./StaffMobile";

const QUERY = "(min-width: 1024px)";
const GATE_KEY = "eventsmart:staff-gate";

const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

export type Operator = { name: string; initials: string; role: string };

export type StationProps = {
  operator: Operator;
  stations: StaffStation[];
  onStationChange: (gateId: string) => void;
};

export function StaffLoading() {
  return (
    <div role="status" className="flex min-h-dvh items-center justify-center bg-slate-50 text-[13px] text-muted">
      Cargando puesto de control…
    </div>
  );
}

/** Puerta guardada en este dispositivo, si sigue disponible. */
function savedGate(stations: StaffStation[]) {
  if (typeof window === "undefined") return null;
  const id = window.localStorage.getItem(GATE_KEY);
  return stations.some((s) => s.gateId === id) ? id : null;
}

/**
 * Renderiza SOLO una de las dos interfaces (no ambas ocultas con CSS),
 * para no abrir la cámara dos veces. La puerta elegida se recuerda en el dispositivo.
 */
export default function StaffApp({ operator, stations }: { operator: Operator; stations: StaffStation[] }) {
  const desktop = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => null,
  );
  const [gateId, setGateId] = useState(() => savedGate(stations) ?? stations[0]?.gateId ?? null);
  const station = stations.find((s) => s.gateId === gateId) ?? stations[0];

  const changeStation = (id: string) => {
    setGateId(id);
    window.localStorage.setItem(GATE_KEY, id);
  };

  if (desktop === null) return <StaffLoading />;
  if (!station) return <NoStations operator={operator} />;

  const props: StationProps = { operator, stations, onStationChange: changeStation };
  return <StationView key={station.gateId} station={station} desktop={desktop} {...props} />;
}

function StationView({ station, desktop, ...props }: StationProps & { station: StaffStation; desktop: boolean }) {
  const v = useValidator(station);
  return desktop ? <StaffDesktop v={v} {...props} /> : <StaffMobile v={v} {...props} />;
}

function NoStations({ operator }: { operator: Operator }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-slate-50 px-6 text-center">
      <Logo />
      <div className="max-w-sm rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-8">
        <h1 className="text-[15px] font-extrabold text-ink">No hay puertas habilitadas</h1>
        <p className="mt-1 text-[12.5px] text-muted">
          Ningún evento activo tiene puertas de acceso configuradas. Pide a un administrador que las registre para empezar a validar.
        </p>
        <p className="mt-4 text-[11px] text-muted">Sesión: {operator.name}</p>
      </div>
      <Link href="/" className="text-[12.5px] font-bold text-brand">
        ← Volver al inicio
      </Link>
    </main>
  );
}
