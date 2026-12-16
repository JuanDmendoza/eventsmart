"use client";

import { useCallback, useEffect, useState } from "react";
import { DOC_MAX, initialsOf, isDocFormat, normalize } from "@/lib/text";
import type { Ticket } from "@/lib/types";
import { validateImage } from "@/lib/storage";
import { feedback, type Incident, type NewIncident, type Status, type useValidator, type Validation } from "../_lib/useValidator";
import Scanner from "./Scanner";
import {
  ClosedBanner,
  ConnectionPill,
  formatDoc,
  Logo,
  OfflineBanner,
  PassBadge,
  PausedBanner,
  ResultAnnouncer,
  resultTitle,
  StationSelect,
  StatusTag,
  statusMeta,
} from "./shared";
import type { Operator, StationProps } from "./StaffApp";

/* =========================================================
   Staff — móvil. Pensado para una mano y escaneo continuo:
   botones grandes, feedback con vibración + tono, y reanudación
   automática tras un acceso válido.
   ========================================================= */

type Tab = "scan" | "manual" | "history" | "incident";
type V = ReturnType<typeof useValidator>;

// Debe coincidir con la duración de `animate-grow` en globals.css
const AUTO_NEXT_MS = 2500;

export default function StaffMobile({ v, operator, stations, onStationChange }: { v: V } & StationProps) {
  const [tab, setTab] = useState<Tab>("scan");
  const [incidentPreset, setIncidentPreset] = useState<string | null>(null);

  const report = (r: Validation) => {
    setIncidentPreset(r.status === "used" ? "Reingreso / Boleto Duplicado" : "Boleto Falso / Clonado Sospechoso");
    setTab("incident");
  };

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="flex items-center justify-between px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <h1 className="sr-only">Control de puerta · {v.station.gateName}</h1>
            <Logo small />
            <span className="rounded border border-brand-border bg-brand-surface px-1.5 py-0.5 text-[8.5px] font-extrabold tracking-[0.06em] text-brand">STAFF</span>
          </div>
          <div className="flex items-center gap-3">
            <ConnectionPill online={v.offline.online} />
            <span className="flex size-7 items-center justify-center rounded-full bg-brand text-[10px] font-extrabold text-white" title={operator.name}>
              <span aria-hidden="true">{operator.initials}</span>
              <span className="sr-only">Sesión: {operator.name}</span>
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 border-t border-slate-100 px-4 py-1.5 text-[11px]">
          <StationSelect stations={stations} value={v.station.gateId} onChange={onStationChange} className="min-w-0 flex-1" />
          <span className="shrink-0 font-semibold text-muted">{operator.role}</span>
        </div>
      </header>

      <main className="flex-1 px-4 pb-28 pt-4">
        <OfflineBanner offline={v.offline} />
        {v.paused && <PausedBanner />}
        {!v.paused && v.closed && <ClosedBanner reason={v.closed} />}
        {tab === "scan" && <ScanTab v={v} onReport={report} onManual={() => setTab("manual")} onHistory={() => setTab("history")} />}
        {tab === "manual" && <ManualTab v={v} onReport={report} />}
        {tab === "history" && <HistoryTab v={v} />}
        {tab === "incident" && (
          <IncidentTab
            key={incidentPreset ?? "none"}
            preset={incidentPreset}
            incidents={v.incidents}
            gateName={v.station.gateName}
            operator={operator}
            onSubmit={v.reportIncident}
            onCancel={() => setTab("scan")}
          />
        )}
      </main>

      <TabBar tab={tab} onChange={setTab} />
    </div>
  );
}

/* ---------------- Escanear QR ---------------- */

function ScanTab({ v, onReport, onManual, onHistory }: { v: V; onReport: (r: Validation) => void; onManual: () => void; onHistory: () => void }) {
  const [result, setResult] = useState<Validation | null>(null);
  const [busy, setBusy] = useState(false);
  const { validate } = v;

  const onDetect = useCallback(
    async (text: string) => {
      setBusy(true);
      const r = await validate(text, "qr");
      setBusy(false);
      feedback(r.status);
      setResult(r);
    },
    [validate],
  );

  // Acceso válido: vuelve a escanear solo. Alertas: esperan a que el staff confirme.
  useEffect(() => {
    if (result?.status !== "valid") return;
    const t = setTimeout(() => setResult(null), AUTO_NEXT_MS);
    return () => clearTimeout(t);
  }, [result]);

  return (
    <div className="space-y-4">
      <h2 className="sr-only">Escanear QR</h2>
      <ResultAnnouncer r={result} />
      <Scanner
        onDetect={onDetect}
        paused={!!result || busy}
        flash={result?.status ?? null}
        onManual={onManual}
        className={`w-full transition-[height] duration-300 ${result ? "h-[26dvh] min-h-[180px]" : "h-[46dvh] min-h-[280px]"}`}
      />

      {result ? (
        <>
          <ResultCard r={result} />
          <button
            type="button"
            onClick={() => setResult(null)}
            className="relative flex w-full cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-xl bg-brand py-4 text-[15px] font-bold text-white shadow-[0_6px_16px_-4px_rgba(37,99,235,0.5)] active:bg-brand-dark"
          >
            {result.status === "valid" && (
              <span key={result.id} className="absolute inset-y-0 left-0 animate-grow bg-white/15" />
            )}
            <span className="relative">
              Siguiente escaneo <span aria-hidden="true">→</span>
            </span>
          </button>
          {result.status !== "valid" && (
            <button
              type="button"
              onClick={() => onReport(result)}
              className="w-full cursor-pointer rounded-xl border border-rose-200 bg-white py-3 text-[13px] font-bold text-rose-700 active:bg-rose-50"
            >
              <span aria-hidden="true">⚠ </span>Reportar incidencia
            </button>
          )}
        </>
      ) : (
        <p role="status" className="text-center text-[12px] text-muted">
          {busy ? "Validando boleto…" : "Apunta la cámara al QR del boleto. La lectura es automática."}
        </p>
      )}

      <section aria-labelledby="ultimos-registros" className="rounded-2xl border border-slate-200 bg-white p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <h3 id="ultimos-registros" className="text-[12.5px] font-extrabold text-ink">
            Últimos registros
          </h3>
          <button type="button" onClick={onHistory} className="cursor-pointer text-[11.5px] font-bold text-brand">
            Ver historial <span aria-hidden="true">→</span>
          </button>
        </div>
        <ul className="divide-y divide-slate-100">
          {v.history.slice(0, 3).map((h) => (
            <li key={h.id} className="flex items-center justify-between py-2">
              <span className="flex min-w-0 items-center gap-2.5">
                <Avatar status={h.status} name={h.ticket?.holder} />
                <span className="min-w-0">
                  <span className="block truncate text-[12.5px] font-bold text-ink">{h.ticket?.holder ?? "Código no registrado"}</span>
                  <span className="block truncate text-[10.5px] text-muted">
                    {h.ticket?.code ?? h.input} • {h.ticket?.pass ?? "Desconocido"}
                  </span>
                </span>
              </span>
              <span className="text-right">
                <span className={`block text-[10.5px] font-bold ${statusMeta[h.status].text}`}>{statusMeta[h.status].short}</span>
                <span className="block font-mono text-[10px] text-muted">{h.time}</span>
              </span>
            </li>
          ))}
          {v.history.length === 0 && <li className="py-3 text-center text-[11.5px] text-muted">{v.loadError ?? "Aún no hay lecturas en esta puerta."}</li>}
        </ul>
      </section>
    </div>
  );
}

function Avatar({ status, name }: { status: Status; name?: string }) {
  const tone = status === "valid" ? "bg-emerald-50 text-emerald-700" : status === "used" ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700";
  return (
    <span aria-hidden="true" className={`flex size-8 shrink-0 items-center justify-center rounded-full text-[10.5px] font-extrabold ${tone}`}>
      {name ? initialsOf(name) : "?"}
    </span>
  );
}

export function ResultCard({ r }: { r: Validation }) {
  const m = statusMeta[r.status];
  const t = r.ticket;
  return (
    <article aria-labelledby={`resultado-${r.id}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className={`flex items-center justify-between px-4 py-3 text-white ${m.bg}`}>
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-full bg-white/25 text-xl font-black">{m.icon}</span>
          <div>
            <h3 id={`resultado-${r.id}`} className="text-[17px] font-extrabold leading-tight">
              {resultTitle(r)}
            </h3>
            <p className="text-[11.5px] font-semibold text-white/90">
              {t ? `${t.pass} • ${t.code}` : m.sub}
              {r.offline && " • sin conexión, pendiente de enviar"}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="font-mono text-[13px] font-bold">{r.time}</p>
          {r.ms !== undefined && <p className="text-[9.5px] text-white/90">{r.ms} ms</p>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 p-4">
        <div>
          <p className="text-[9.5px] font-extrabold tracking-[0.06em] text-muted">ASISTENTE</p>
          <p className="text-[14px] font-extrabold text-ink">{t?.holder ?? "No registrado"}</p>
          <p className="font-mono text-[10.5px] text-muted">{t ? `DOC ${t.doc}` : r.input.slice(0, 28)}</p>
        </div>
        <div>
          <p className="text-[9.5px] font-extrabold tracking-[0.06em] text-muted">PUERTA ASIGNADA</p>
          <p className="text-[13px] font-extrabold text-brand">{t?.zone ?? "—"}</p>
          <p className="text-[10.5px] text-muted">{t?.gate ?? ""}</p>
        </div>
        {t && !t.adult && r.status === "valid" && (
          <p className="col-span-2 rounded-lg bg-amber-50 px-3 py-2 text-[11.5px] font-bold text-amber-800"><span aria-hidden="true">⚠ </span>Menor de edad: verificar acompañante y no entregar pulsera de bar.</p>
        )}
        <p className={`col-span-2 rounded-lg border px-3 py-2 text-[11.5px] font-semibold ${m.soft}`}>{m.instruction(r)}</p>
      </div>
    </article>
  );
}

/* ---------------- Ingreso manual por documento ---------------- */

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "K", "0", "⌫"];

function ManualTab({ v, onReport }: { v: V; onReport: (r: Validation) => void }) {
  const [doc, setDoc] = useState("");
  const [searched, setSearched] = useState(false);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [result, setResult] = useState<Validation | null>(null);

  const formatted = formatDoc(doc);
  const valid = isDocFormat(doc);

  const reset = () => {
    setSearched(false);
    setTicket(null);
    setError(false);
    setResult(null);
  };

  const press = (k: string) => {
    reset();
    if (k === "⌫") setDoc((d) => d.slice(0, -1));
    else setDoc((d) => (normalize(d).length >= DOC_MAX ? d : d + k));
  };

  const clear = () => {
    setDoc("");
    reset();
  };

  const search = async () => {
    setBusy(true);
    setError(false);
    try {
      setTicket(await v.lookup(doc));
      setSearched(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    setBusy(true);
    const r = await v.validate(doc, "manual");
    setBusy(false);
    feedback(r.status);
    setResult(r);
  };

  return (
    <div className="space-y-3">
      <ResultAnnouncer r={result} />
      <div>
        <h2 className="text-[17px] font-extrabold text-ink">Ingreso Manual por ID</h2>
        <p className="text-[11.5px] text-muted">Usa el documento (RUT / cédula / DNI) si el QR no se puede leer.</p>
      </div>

      {/* Lo que se va tecleando se lee en voz (región viva educada: no interrumpe). */}
      <div className={`rounded-2xl border-2 bg-white px-4 py-3 ${valid ? "border-brand" : "border-slate-200"}`}>
        <div className="flex items-center justify-between text-[9.5px] font-extrabold tracking-[0.06em]">
          <span id="doc-ingresado" className="text-muted">
            DOCUMENTO INGRESADO
          </span>
          {doc && <span className={valid ? "text-emerald-700" : "text-amber-700"}>{valid ? "✓ Formato válido" : "Formato incompleto"}</span>}
        </div>
        <p aria-labelledby="doc-ingresado" aria-live="polite" className="mt-1 min-h-9 font-mono text-[28px] font-bold tracking-tight text-ink">
          {formatted || <span aria-hidden="true" className="text-slate-400">00.000.000-0</span>}
        </p>
      </div>

      {result ? (
        <>
          <ResultCard r={result} />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={clear} className="cursor-pointer rounded-xl bg-brand py-3 text-[13px] font-bold text-white active:bg-brand-dark">
              Nuevo ingreso
            </button>
            {result.status !== "valid" ? (
              <button type="button" onClick={() => onReport(result)} className="cursor-pointer rounded-xl border border-rose-200 bg-white py-3 text-[13px] font-bold text-rose-700">
                <span aria-hidden="true">⚠ </span>Reportar
              </button>
            ) : (
              <span />
            )}
          </div>
        </>
      ) : searched ? (
        ticket ? (
          <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-full bg-brand-surface text-[12px] font-extrabold text-brand">
                {initialsOf(ticket.holder)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[14.5px] font-extrabold text-ink">{ticket.holder}</p>
                <p className="font-mono text-[10.5px] text-muted">DOC {ticket.doc} • Titular</p>
              </div>
              <PassBadge pass={ticket.pass} />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-[11.5px]">
              <div>
                <p className="text-[9.5px] font-extrabold tracking-[0.06em] text-muted">SECTOR / ZONA</p>
                <p className="font-bold text-ink">{ticket.zone}</p>
                <p className="text-muted">{ticket.code}</p>
              </div>
              <div>
                <p className="text-[9.5px] font-extrabold tracking-[0.06em] text-muted">PUERTA ASIGNADA</p>
                <p className="font-bold text-brand">{ticket.gate}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={confirm}
              disabled={busy}
              className="mt-4 w-full cursor-pointer rounded-xl bg-brand py-3.5 text-[14px] font-bold text-white shadow-[0_6px_16px_-4px_rgba(37,99,235,0.5)] active:bg-brand-dark disabled:cursor-wait disabled:bg-slate-300"
            >
              {busy ? "Validando…" : "Validar e Ingresar Asistente"}
            </button>
          </article>
        ) : (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12.5px] font-semibold text-rose-700">
            <span aria-hidden="true">✕ </span>No hay boletos de este evento asociados al documento {formatted}. Verifica el número o reporta la incidencia.
          </p>
        )
      ) : error ? (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12.5px] font-semibold text-amber-800">
          Sin conexión con el servidor. Reintenta la búsqueda en unos segundos.
        </p>
      ) : null}

      {!result && (
        <>
          <p id="teclado" className="pt-1 text-[10px] font-extrabold tracking-[0.06em] text-muted">
            TECLADO NUMÉRICO DE VALIDACIÓN
          </p>
          <div role="group" aria-labelledby="teclado" className="grid grid-cols-3 gap-2 touch-manipulation">
            {KEYS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => press(k)}
                aria-label={k === "⌫" ? "Borrar" : k}
                className={`h-14 cursor-pointer select-none rounded-xl border text-[20px] font-bold transition-colors active:scale-[0.97] ${
                  k === "⌫"
                    ? "border-rose-100 bg-rose-50 text-rose-700 active:bg-rose-100"
                    : k === "K"
                      ? "border-brand-border bg-brand-surface text-brand active:bg-blue-100"
                      : "border-slate-200 bg-white text-ink active:bg-slate-100"
                }`}
              >
                {k}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={clear} className="cursor-pointer rounded-xl border border-slate-200 bg-white py-3.5 text-[13px] font-bold text-ink active:bg-slate-100">
              Limpiar Campo
            </button>
            <button
              type="button"
              disabled={!valid || busy}
              onClick={search}
              className="cursor-pointer rounded-xl bg-brand py-3.5 text-[13px] font-bold text-white active:bg-brand-dark disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {busy ? (
                "Buscando…"
              ) : (
                <>
                  <span aria-hidden="true">🔍 </span>Buscar en Base
                </>
              )}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------- Historial ---------------- */

function HistoryTab({ v }: { v: V }) {
  const [filter, setFilter] = useState<"all" | Status>("all");
  const [q, setQ] = useState("");
  const query = normalize(q);

  const rows = v.history.filter(
    (h) =>
      (filter === "all" || h.status === filter) &&
      (!query || normalize(`${h.ticket?.holder ?? ""}${h.ticket?.code ?? h.input}${h.ticket?.doc ?? ""}`).includes(query)),
  );

  const tabs: { id: "all" | Status; label: string }[] = [
    { id: "all", label: `Todos (${v.stats.total})` },
    { id: "valid", label: `Exitosos (${v.stats.ok})` },
    { id: "used", label: `Duplicados (${v.stats.duplicates})` },
    { id: "invalid", label: `Inválidos (${v.stats.invalid})` },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[10px] font-extrabold tracking-[0.06em] text-muted">
            {v.station.gateName.toUpperCase()}
            {v.station.terminal && ` • TERMINAL ${v.station.terminal}`}
          </p>
          <h2 className="text-[17px] font-extrabold text-ink">Historial de Escaneos</h2>
        </div>
        <div className="text-right">
          <p className="text-[9.5px] font-extrabold tracking-[0.06em] text-muted">LECTURAS</p>
          <p className="text-[20px] font-extrabold text-ink">{v.stats.total}</p>
        </div>
      </div>

      <input
        type="search"
        aria-label="Buscar en el historial"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar nombre, código o documento..."
        className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-[13px] outline-none placeholder:text-muted focus:border-brand"
      />

      <div role="group" aria-label="Filtrar por resultado" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
            aria-pressed={filter === t.id}
            className={`shrink-0 cursor-pointer rounded-full border px-3 py-1.5 text-[11.5px] font-bold ${
              filter === t.id ? "border-brand bg-brand text-white" : "border-slate-200 bg-white text-muted"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <p role="status" className="sr-only">
        {rows.length} {rows.length === 1 ? "registro" : "registros"}
      </p>
      <ul className="space-y-2">
        {rows.map((h) => (
          <li
            key={h.id}
            className={`rounded-xl border bg-white p-3 ${h.status === "used" ? "border-amber-200" : h.status === "invalid" ? "border-rose-200" : "border-slate-200"}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-extrabold text-ink">{h.ticket?.holder ?? "Código no registrado"}</p>
                <p className="font-mono text-[10.5px] text-muted">
                  {h.ticket?.code ?? h.input} {h.method === "manual" && "• Manual"}
                </p>
              </div>
              <span className="shrink-0 font-mono text-[11px] font-bold text-muted">{h.time}</span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="truncate text-[10.5px] font-bold uppercase text-brand">{h.ticket?.zone ?? "—"}</span>
              <StatusTag status={h.status} firstGate={h.firstUse?.gate} />
            </div>
            {h.status === "used" && h.firstUse && (
              <p className="mt-1.5 text-[10.5px] font-semibold text-amber-800">
                Re-ingreso: primer uso {h.firstUse.time} hrs en {h.firstUse.gate}
              </p>
            )}
          </li>
        ))}
        {rows.length === 0 && <li className="py-8 text-center text-[12.5px] text-muted">Sin registros.</li>}
      </ul>
    </div>
  );
}

/* ---------------- Reportar incidencia ---------------- */

const INCIDENT_TYPES = [
  "Boleto Falso / Clonado Sospechoso",
  "Reingreso / Boleto Duplicado",
  "Documento no coincide con titular",
  "Menor de edad sin acompañante",
  "Falla de molinete / terminal",
  "Altercado en fila",
];
const URGENCIES: Incident["urgency"][] = ["Baja", "Media", "Alta", "Crítica"];
const MAX_PHOTOS = 3;

function IncidentTab({
  preset,
  incidents,
  gateName,
  operator,
  onSubmit,
  onCancel,
}: {
  preset: string | null;
  incidents: Incident[];
  gateName: string;
  operator: Operator;
  onSubmit: (i: NewIncident) => Promise<void>;
  onCancel: () => void;
}) {
  const [type, setType] = useState(preset ?? INCIDENT_TYPES[0]);
  const [urgency, setUrgency] = useState<Incident["urgency"]>(preset ? "Alta" : "Media");
  const [notes, setNotes] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickFiles = (list: FileList | null) => {
    const picked = [...(list ?? [])].slice(0, MAX_PHOTOS);
    const bad = picked.map(validateImage).find(Boolean);
    setError(bad ?? (list && list.length > MAX_PHOTOS ? `Máximo ${MAX_PHOTOS} fotos.` : null));
    if (!bad) setFiles(picked);
  };

  const urgencyStyle = (u: Incident["urgency"]) =>
    urgency !== u
      ? "border-slate-200 bg-white text-muted"
      : u === "Crítica" || u === "Alta"
        ? "border-rose-600 bg-rose-600 text-white"
        : u === "Media"
          ? "border-amber-400 bg-amber-400 text-ink"
          : "border-brand bg-brand text-white";

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (sending) return;
        setSending(true);
        setError(null);
        setSent(false);
        try {
          await onSubmit({ type, urgency, notes, files });
          setNotes("");
          setFiles([]);
          setSent(true);
        } catch (err) {
          setError(err instanceof Error ? err.message : "No se pudo registrar la incidencia.");
        } finally {
          setSending(false);
        }
      }}
    >
      <div className="flex items-center justify-between">
        <h2 className="text-[17px] font-extrabold text-ink">Reportar Incidencia</h2>
        <span className={`rounded px-2 py-0.5 text-[9.5px] font-extrabold ${urgency === "Crítica" || urgency === "Alta" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800"}`}>
          PRIORIDAD {urgency.toUpperCase()}
        </span>
      </div>

      {sent && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12.5px] font-bold text-emerald-800">
          <span aria-hidden="true">✓ </span>Incidencia registrada y enviada al panel de administración.
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12.5px] font-bold text-rose-700">
          {error}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-3 text-[11.5px]">
        <div>
          <p className="text-[9.5px] font-extrabold tracking-[0.06em] text-muted">PUERTA</p>
          <p className="font-bold text-ink">{gateName}</p>
        </div>
        <div>
          <p className="text-[9.5px] font-extrabold tracking-[0.06em] text-muted">OPERADOR</p>
          <p className="font-bold text-ink">
            {operator.name} ({operator.initials})
          </p>
        </div>
      </div>

      <label className="block">
        <span className="mb-1.5 block text-[12px] font-bold text-ink">Tipo de Incidencia</span>
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-[13px] font-semibold text-ink outline-none focus:border-brand"
        >
          {INCIDENT_TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>

      <fieldset>
        <legend className="mb-1.5 block text-[12px] font-bold text-ink">Nivel de Urgencia</legend>
        <div className="grid grid-cols-4 gap-1.5">
          {URGENCIES.map((u) => (
            <button key={u} type="button" aria-pressed={urgency === u} onClick={() => setUrgency(u)} className={`cursor-pointer rounded-lg border py-2.5 text-[12px] font-bold ${urgencyStyle(u)}`}>
              {u}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="block">
        <span className="mb-1.5 block text-[12px] font-bold text-ink">Notas Breves de Incidencia</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="Describe lo ocurrido: comportamiento, código leído, documento presentado..."
          className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[13px] outline-none placeholder:text-muted focus:border-brand"
        />
      </label>

      {/* sr-only en vez de hidden: el campo sigue siendo alcanzable con teclado y lector de pantalla. */}
      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white py-3 text-[12.5px] font-bold text-muted active:bg-slate-50 has-focus-visible:outline-2 has-focus-visible:outline-brand">
        <span aria-hidden="true">📷</span> {files.length ? `${files.length} foto(s) adjunta(s)` : `Tomar o subir evidencia (máx. ${MAX_PHOTOS})`}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          capture="environment"
          multiple
          className="sr-only"
          onChange={(e) => {
            pickFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </label>

      <button
        type="submit"
        disabled={sending}
        aria-busy={sending}
        className="w-full cursor-pointer rounded-xl bg-rose-600 py-4 text-[14px] font-bold text-white shadow-[0_6px_16px_-4px_rgba(244,63,94,0.5)] active:bg-rose-700 disabled:cursor-wait disabled:opacity-70"
      >
        {sending ? (
          files.length ? "Subiendo fotos…" : "Enviando…"
        ) : (
          <>
            <span aria-hidden="true">⚠ </span>Emitir Alerta a Seguridad
          </>
        )}
      </button>
      <button type="button" onClick={onCancel} className="w-full cursor-pointer py-2 text-[12.5px] font-bold text-brand">
        <span aria-hidden="true">← </span>Cancelar y volver al escáner
      </button>

      {incidents.length > 0 && (
        <section aria-labelledby="enviadas" className="space-y-2 pt-2">
          <h3 id="enviadas" className="text-[10px] font-extrabold tracking-[0.06em] text-muted">
            ENVIADAS EN ESTE TURNO
          </h3>
          {incidents.map((i) => (
            <div key={i.id} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[12px]">
              <div className="flex justify-between">
                <strong className="text-ink">{i.type}</strong>
                <span className="font-mono text-[10.5px] text-muted">{i.time}</span>
              </div>
              <p className="text-[11px] text-muted">
                Urgencia {i.urgency}
                {i.photos.length > 0 && ` • ${i.photos.length} foto(s)`}
                {i.notes && ` • ${i.notes}`}
              </p>
            </div>
          ))}
        </section>
      )}
    </form>
  );
}

/* ---------------- Barra inferior ---------------- */

function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const items: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "scan", label: "Escanear QR", icon: <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10" /> },
    {
      id: "manual",
      label: "Ingreso ID",
      icon: (
        <>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <circle cx="9" cy="11" r="2" />
          <path d="M6 16c.5-1.5 1.7-2 3-2s2.5.5 3 2M14 10h4M14 13h3" />
        </>
      ),
    },
    {
      id: "history",
      label: "Historial",
      icon: (
        <>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5M12 7v5l3 2" />
        </>
      ),
    },
    { id: "incident", label: "Crear Alerta", icon: <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01" /> },
  ];

  return (
    <nav aria-label="Secciones del puesto" className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
      <ul className="grid grid-cols-4">
        {items.map((it) => {
          const active = it.id === tab;
          return (
            <li key={it.id}>
              <button
                type="button"
                onClick={() => onChange(it.id)}
                aria-current={active ? "page" : undefined}
                className={`flex w-full cursor-pointer flex-col items-center gap-1 py-2.5 text-[10.5px] font-bold ${active ? "text-brand" : "text-muted"}`}
              >
                <span className={`flex h-7 w-12 items-center justify-center rounded-full ${active ? "bg-brand-surface" : ""}`}>
                  <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {it.icon}
                  </svg>
                </span>
                {it.label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
