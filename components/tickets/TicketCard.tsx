import { localizePath, type Locale } from "@/lib/i18n";
import { getPageDictionary } from "@/lib/i18n/page";
import type { MyTicket } from "@/lib/types";
import CancelTicketButton from "./CancelTicketButton";
import TransferTicketButton from "./TransferTicketButton";
import QrCode, { ScanFrame } from "./QrCode";

/* =========================================================
   Boleto digital. Un solo componente con dos lecturas:
   - md+: horizontal, perforación vertical, QR a la derecha.
   - teléfono: vertical, banda oscura arriba, perforación horizontal.
   ========================================================= */

const PinIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
    <circle cx="12" cy="10" r="3" />
  </svg>
);

export const DownloadIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

export const CalendarIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2">
    <rect x="3" y="4" width="18" height="18" rx="2" />
    <path d="M16 2v4M8 2v4M3 10h18" />
  </svg>
);

/** Descargas de un boleto en el idioma de la página (servidas por app/[lang]/mis-boletos/[code]/[archivo]/route.ts). */
export const ticketFile = (locale: Locale, code: string, file: "boleto.pdf" | "calendario.ics") =>
  localizePath(locale, `/mis-boletos/${encodeURIComponent(code)}/${file}`);

function Info({
  label,
  value,
  sub,
  valueClass = "text-ink",
  subClass = "text-muted",
  className = "",
}: {
  label: string;
  value: string;
  sub?: string;
  valueClass?: string;
  subClass?: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="text-[9.5px] font-extrabold tracking-[0.08em] text-muted">{label}</dt>
      <dd className={`mt-0.5 text-[13px] font-extrabold md:text-[15px] ${valueClass}`}>{value}</dd>
      {sub && <dd className={`text-[10.5px] ${subClass}`}>{sub}</dd>}
    </div>
  );
}

/** "VIP Gold" → "GOLD", "Fast-Track / Palco" → "PALCO", "General" → "GENERAL". */
const passShort = (pass: string) => pass.split(/[\s/]+/).filter(Boolean).pop()!.toUpperCase();

/** Boleto destacado. `when` es el texto de cuándo empieza ("Comienza en 3 días", "Evento en curso"). */
export default async function TicketCard({ ticket: t, when }: { ticket: MyTicket; when: string }) {
  const { locale, t: d } = await getPageDictionary();
  const place = t.event.city ? `${t.event.venue}, ${t.event.city}` : t.event.venue;
  return (
    <article aria-labelledby={`boleto-${t.code}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_10px_30px_-12px_rgba(15,23,42,0.15)] md:flex">
      {/* Banda superior (teléfono) */}
      <div className="flex items-center justify-between bg-ink px-4 py-2.5 md:hidden">
        <span className="flex items-center gap-1.5 text-[10px] font-extrabold tracking-[0.06em] text-white">
          <span aria-hidden="true" className="flex size-3.5 items-center justify-center rounded-full bg-emerald-500 text-[8px]">
            ✓
          </span>
          {d.tickets.verified}
        </span>
        <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold text-ink">{t.pass.toUpperCase()}</span>
      </div>

      {/* Datos */}
      <div className="flex-1 p-4 md:p-8">
        <div className="mb-3 hidden items-center justify-between md:flex">
          <span className="rounded bg-brand-surface px-2 py-1 text-[9.5px] font-extrabold tracking-[0.08em] text-brand">{d.tickets.verified}</span>
          <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[10.5px] font-extrabold text-amber-800">
            <span aria-hidden="true">☆ </span>
            {t.pass}
          </span>
        </div>

        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-extrabold tracking-[0.08em] text-brand md:hidden">{d.tickets.official}</p>
            <h2 id={`boleto-${t.code}`} className="text-lg font-extrabold leading-tight tracking-[-0.02em] text-ink md:text-[30px]">
              {t.event.name}
            </h2>
            <p className="mt-1 flex items-center gap-1 text-[11px] text-muted md:text-[12.5px]">
              <PinIcon /> {place}
            </p>
          </div>
          <span
            aria-hidden="true"
            className="shrink-0 rounded-lg border border-brand-border bg-brand-surface px-2 py-1 text-center text-[8px] font-bold leading-tight text-muted md:hidden"
          >
            {d.tickets.access}
            <br />
            <span className="text-[11px] font-extrabold text-brand">{passShort(t.pass)}</span>
          </span>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4 md:mt-6 md:max-w-[520px] md:p-5">
          <Info label={d.tickets.holder} value={t.holder} sub={d.tickets.docSub(t.doc)} />
          <Info label={d.tickets.zone} value={t.zone} sub={t.gate ?? d.tickets.gatePending} valueClass="text-brand" />
          <Info
            label={d.tickets.code}
            value={t.code}
            sub={t.status === "Ingresado" ? d.tickets.used : d.tickets.unused}
            valueClass="font-mono text-ink"
          />
          <Info label={d.tickets.date} value={t.event.dates} sub={when} subClass="font-bold text-emerald-700" />
        </dl>

        <div className="mt-6 hidden flex-wrap gap-3 md:flex">
          <a
            href={ticketFile(locale, t.code, "boleto.pdf")}
            className="flex cursor-pointer items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-[12.5px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] transition-all hover:-translate-y-px hover:bg-brand-dark"
          >
            <DownloadIcon /> {d.tickets.downloadPdf}
          </a>
          <a
            href={ticketFile(locale, t.code, "calendario.ics")}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-[12.5px] font-bold text-ink transition-colors hover:bg-slate-50"
          >
            <CalendarIcon /> {d.tickets.addCalendar}
          </a>
          {t.transferable && <TransferTicketButton code={t.code} className="px-2 py-2.5 text-[12.5px]" />}
          {t.cancellable && <CancelTicketButton code={t.code} className="px-2 py-2.5 text-[12.5px]" />}
        </div>
      </div>

      {/* Perforación */}
      <div aria-hidden="true" className="relative mx-5 border-t-2 border-dashed border-slate-200 md:mx-0 md:my-5 md:border-l-2 md:border-t-0">
        <span className="absolute -left-[30px] -top-[11px] size-5 rounded-full border border-slate-200 bg-slate-50 md:-left-[11px] md:-top-[31px]" />
        <span className="absolute -right-[30px] -top-[11px] size-5 rounded-full border border-slate-200 bg-slate-50 md:-bottom-[31px] md:-left-[11px] md:right-auto md:top-auto" />
      </div>

      {/* Token / QR */}
      <div className="flex flex-col items-center justify-center p-5 md:w-[280px] md:bg-brand-surface/60 md:p-6">
        <p className="mb-4 self-start text-[10px] font-extrabold tracking-[0.08em] text-muted max-md:hidden">{d.tickets.token}</p>
        <ScanFrame className="w-full max-w-[200px]">
          <div className="rounded-xl bg-white p-4 shadow-[0_6px_18px_-6px_rgba(15,23,42,0.18)]">
            <QrCode payload={t.qr} label={d.tickets.qrLabel(t.code)} className="aspect-square w-full" />
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[10px] font-bold text-emerald-700 max-md:hidden">
              <span aria-hidden="true" className="size-1.5 animate-pulse-dot rounded-full bg-emerald-500" />
              {t.terminal ? d.tickets.terminal(t.terminal) : d.tickets.readyToScan}
            </p>
          </div>
        </ScanFrame>
      </div>
    </article>
  );
}
