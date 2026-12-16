import { passTier } from "@/lib/passes";
import type { AccessType, PassType, StaffStation } from "@/lib/types";
import type { Status, Validation } from "../_lib/useValidator";

/* =========================================================
   Piezas compartidas por la vista de escritorio y la móvil.
   ========================================================= */

export const statusMeta: Record<
  Status,
  { title: string; short: string; sub: string; bg: string; soft: string; text: string; icon: string; instruction: (v: Validation) => string }
> = {
  valid: {
    title: "¡ACCESO PERMITIDO!",
    short: "Permitido",
    sub: "Entrada Permitida",
    // Tonos 600/700: el texto blanco sobre la franja y el texto de color sobre blanco pasan el contraste AA.
    bg: "bg-emerald-700",
    soft: "bg-emerald-50 border-emerald-200 text-emerald-800",
    text: "text-emerald-700",
    icon: "✓",
    instruction: (v) =>
      v.ticket?.pass.startsWith("VIP")
        ? "¡Bienvenido! Entregar pulsera dorada y dirigir al acceso VIP."
        : "¡Bienvenido al festival! Entregar pulsera verde oficial.",
  },
  used: {
    title: "YA UTILIZADO",
    short: "Ya Utilizado",
    sub: "Alerta Duplicado",
    bg: "bg-amber-700",
    soft: "bg-amber-50 border-amber-200 text-amber-800",
    text: "text-amber-700",
    icon: "!",
    instruction: (v) =>
      `No permitir ingreso. Primer ingreso: ${v.firstUse?.time ?? "--"} hrs en ${v.firstUse?.gate ?? "otra puerta"}. Solicitar documento y avisar a supervisor.`,
  },
  invalid: {
    title: "DENEGADO",
    short: "Denegado",
    sub: "Boleto Inválido",
    bg: "bg-rose-600",
    soft: "bg-rose-50 border-rose-200 text-rose-800",
    text: "text-rose-700",
    icon: "✕",
    instruction: (v) =>
      v.reason === "error"
        ? "Sin conexión con el servidor: la lectura NO se registró. Reintenta en unos segundos."
        : v.reason === "paused"
          ? "Validación pausada por administración: no permitir ingresos hasta que se reanude."
        : v.reason === "closed"
          ? `${v.detail ?? "Hoy no se admiten ingresos a este evento."} La lectura NO se registró: revisa que estés en la puerta del evento correcto.`
        : v.reason === "cancelled"
          ? "No permitir ingreso. El boleto fue cancelado: dirigir al asistente a taquilla."
        : v.reason === "forged"
          ? "QR no auténtico (firma inválida o QR antiguo). No permitir ingreso con este QR: pedir que lo abra de nuevo en Mis Boletos o validar por documento."
          : "No permitir ingreso. Código no registrado para este evento: verificar con ingreso manual por documento.",
  },
};

/** Título grande del resultado de una lectura (el motivo concreto si lo hay). */
export function resultTitle(r: Validation, validTitle = statusMeta.valid.title) {
  if (r.reason === "error") return "SIN CONEXIÓN";
  if (r.reason === "paused") return "VALIDACIÓN PAUSADA";
  if (r.reason === "closed") return "FUERA DE FECHA";
  if (r.reason === "cancelled") return "BOLETO CANCELADO";
  if (r.reason === "forged") return "QR NO AUTÉNTICO";
  return r.status === "valid" ? validTitle : statusMeta[r.status].title;
}

/**
 * Anuncia cada lectura a los lectores de pantalla (región viva que no se desmonta: si apareciera
 * junto con el texto, muchos lectores no la leerían). Un nodo por lectura, así se repite aunque
 * dos resultados seguidos digan lo mismo.
 */
export function ResultAnnouncer({ r }: { r: Validation | null }) {
  return (
    <div role="alert" aria-atomic="true" className="sr-only">
      {r && (
        <span key={r.id}>
          {statusMeta[r.status].short}. {r.ticket ? `${r.ticket.holder}, ${r.ticket.pass}, ${r.ticket.zone}.` : ""} {statusMeta[r.status].instruction(r)}
        </span>
      )}
    </div>
  );
}

/** Selector de puesto: puertas agrupadas por evento. */
export function StationSelect({
  stations,
  value,
  onChange,
  className = "",
}: {
  stations: StaffStation[];
  value: string;
  onChange: (gateId: string) => void;
  className?: string;
}) {
  const events = [...new Map(stations.map((s) => [s.eventId, s.eventName])).entries()];
  return (
    <label className={`relative flex items-center ${className}`}>
      <span className="sr-only">Puerta de control</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full cursor-pointer appearance-none truncate rounded-lg border border-slate-200 bg-white py-1.5 pl-2.5 pr-7 text-[11.5px] font-bold text-ink outline-none hover:border-slate-300 focus:border-brand"
      >
        {events.map(([id, name]) => (
          <optgroup key={id} label={name}>
            {stations
              .filter((s) => s.eventId === id)
              .map((s) => (
                <option key={s.gateId} value={s.gateId}>
                  {s.gateName} · {s.zone}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      <svg aria-hidden="true" className="pointer-events-none absolute right-2 text-muted" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5">
        <polyline points="6 9 12 15 18 9" />
      </svg>
    </label>
  );
}

// Color según la categoría del pase (su nombre lo define cada evento; ver passTier).
const passTone: Record<AccessType, string> = {
  General: "bg-brand-surface text-brand border-brand-border",
  VIP: "bg-violet-50 text-violet-700 border-violet-200",
  "Fast-Track / Palco": "bg-amber-50 text-amber-700 border-amber-200",
};

export function PassBadge({ pass }: { pass?: PassType }) {
  if (!pass) {
    return <span className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-muted">Desconocido</span>;
  }
  return <span className={`whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${passTone[passTier(pass)]}`}>{pass}</span>;
}

export function StatusTag({ status, firstGate }: { status: Status; firstGate?: string }) {
  const m = statusMeta[status];
  const label = status === "used" && firstGate ? `${m.short} (${firstGate})` : status === "invalid" ? "Denegado" : m.short;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${m.soft}`}>
      <span aria-hidden="true">{m.icon}</span> {label}
    </span>
  );
}

/** "18492102k" → "18.492.102-K" */
export function formatDoc(raw: string) {
  const s = raw.toUpperCase().replace(/[^0-9K]/g, "");
  if (s.length < 2) return s;
  const body = s.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${body}-${s.slice(-1)}`;
}

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <span role="img" aria-label="EventSmart" className="flex select-none items-center gap-0.5">
      <span className={`inline-block -translate-y-0.5 font-script leading-[0.65] text-ink ${small ? "text-[34px]" : "text-[42px]"}`}>E</span>
      <span className={`flex flex-col font-display uppercase leading-[0.82] tracking-[0.04em] text-ink ${small ? "text-[11px]" : "text-[13px]"}`}>
        <span>VENT</span>
        <span>SMART</span>
      </span>
    </span>
  );
}

/** Aviso fijo mientras el admin mantiene la validación del evento en pausa. */
type OfflineState = {
  online: boolean;
  manifestAt: number | null;
  pendingSync: number;
  conflicts: number;
  dismissConflicts: () => void;
  unrecorded: number;
  dismissUnrecorded: () => void;
};

const hhmm = (ms: number) => new Date(ms).toTimeString().slice(0, 5);

/**
 * Estado del modo sin conexión: validando con la copia local, lecturas pendientes de enviar
 * y conflictos detectados al sincronizar (boletos que ya habían entrado por otra puerta).
 */
export function OfflineBanner({ offline: o }: { offline: OfflineState }) {
  return (
    <>
      {!o.online && (
        <p role="status" className="mb-4 rounded-xl border-2 border-sky-300 bg-sky-50 px-4 py-3 text-[12.5px] font-bold text-sky-800">
          <span aria-hidden="true">📴 </span>Sin conexión.{" "}
          {o.manifestAt
            ? `Validando con los boletos descargados a las ${hhmm(o.manifestAt)}. Las lecturas se envían solas al volver la señal.`
            : "No hay boletos descargados en este dispositivo: las lecturas no se pueden validar hasta que vuelva la señal."}
        </p>
      )}
      {o.pendingSync > 0 && (
        <p role="status" className="mb-4 rounded-xl border border-sky-200 bg-white px-4 py-2.5 text-[12px] font-semibold text-sky-700">
          <span aria-hidden="true">⏳ </span>
          {o.pendingSync} {o.pendingSync === 1 ? "lectura pendiente" : "lecturas pendientes"} de sincronizar. No cierres esta página.
        </p>
      )}
      {o.conflicts > 0 && (
        <div role="alert" className="mb-4 flex items-start justify-between gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-[12.5px] font-bold text-amber-800">
          <span>
            ⚠ {o.conflicts} {o.conflicts === 1 ? "ingreso hecho" : "ingresos hechos"} sin conexión ya {o.conflicts === 1 ? "había" : "habían"} entrado por otra puerta (o
            no {o.conflicts === 1 ? "era válido" : "eran válidos"}). Revisa el historial y avisa a tu supervisor.
          </span>
          <button type="button" onClick={o.dismissConflicts} className="cursor-pointer text-[11px] font-bold text-amber-700 hover:underline">
            Entendido
          </button>
        </div>
      )}
      {o.unrecorded > 0 && (
        <div role="alert" className="mb-4 flex items-start justify-between gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-[12.5px] font-bold text-amber-800">
          <span>
            ⚠ {o.unrecorded} {o.unrecorded === 1 ? "ingreso hecho" : "ingresos hechos"} sin conexión no se {o.unrecorded === 1 ? "pudo" : "pudieron"} registrar
            porque el evento ya cerró (o la puerta se eliminó). Avisa a tu supervisor para que no falten en el reporte.
          </span>
          <button type="button" onClick={o.dismissUnrecorded} className="cursor-pointer text-[11px] font-bold text-amber-700 hover:underline">
            Entendido
          </button>
        </div>
      )}
    </>
  );
}

/** Indicador de conexión para la cabecera. */
export function ConnectionPill({ online }: { online: boolean }) {
  return online ? (
    <span role="status" className="flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
      <span aria-hidden="true" className="size-1.5 animate-pulse-dot rounded-full bg-emerald-500" /> En línea
    </span>
  ) : (
    <span role="status" className="flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-sky-500" /> Sin conexión
    </span>
  );
}

/** Aviso de que hoy no se admiten ingresos a este evento (aún no empieza o ya terminó). */
export function ClosedBanner({ reason }: { reason: string }) {
  return (
    <p role="alert" className="mb-4 rounded-xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-[12.5px] font-bold text-amber-800">
      <span aria-hidden="true">📅 </span>
      {reason} Las lecturas en esta puerta no se registran.
    </p>
  );
}

export function PausedBanner() {
  return (
    <p role="alert" className="mb-4 rounded-xl border-2 border-rose-300 bg-rose-50 px-4 py-3 text-[12.5px] font-bold text-rose-700">
      <span aria-hidden="true">⏸ </span>Validación pausada por administración. No se registran ingresos hasta que se reanude.
    </p>
  );
}
