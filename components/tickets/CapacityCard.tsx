import { intlLocale, type Locale } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/dictionaries/es";
import { getPageDictionary } from "@/lib/i18n/page";
import type { TicketCapacity } from "@/lib/services/tickets";

const fmt = (n: number, locale: Locale) => n.toLocaleString(intlLocale(locale));

function Bar({ pct, label, dark = false }: { pct: number; label: string; dark?: boolean }) {
  // Verde hasta 70%, ámbar desde ahí (zona de alerta de aforo)
  const green = Math.min(pct, 70);
  const amber = Math.max(0, Math.min(pct, 100) - 70);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(pct, 100)}
      className={`flex h-2 overflow-hidden rounded-full ${dark ? "bg-white/20" : "bg-slate-100"}`}
    >
      <span className="h-full bg-emerald-500" style={{ width: `${green}%` }} />
      <span className="h-full bg-amber-400" style={{ width: `${amber}%` }} />
    </div>
  );
}

/** En curso: personas dentro del recinto. Antes del evento: boletos vendidos. */
const copy = (c: TicketCapacity, t: Dictionary) => {
  const k = t.tickets.capacity;
  return c.live
    ? { title: k.liveTitle, card: k.liveCard, badge: k.occupied, unit: k.inside }
    : { title: k.soldTitle, card: k.soldCard, badge: k.sold, unit: k.ofCapacity };
};

const pctOf = (c: TicketCapacity) => (c.max > 0 ? Math.round((c.current / c.max) * 100) : 0);

/** Variante "glass" para el hero azul (escritorio). */
export async function CapacityGlass({ capacity: c, gate }: { capacity: TicketCapacity; gate: string | null }) {
  const { locale, t } = await getPageDictionary();
  const pct = pctOf(c);
  const k = copy(c, t);
  return (
    <section aria-label={k.card} className="w-full max-w-[340px] rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-md">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-1.5 text-[10px] font-extrabold tracking-[0.08em] text-white/80">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0" />
            <circle cx="12" cy="20" r="1" />
          </svg>
          {k.title}
        </h2>
        <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
          {pct}% {k.badge}
        </span>
      </div>
      <div className="mt-2 flex items-baseline justify-between">
        <span className="text-[34px] font-extrabold tracking-tight text-white">{fmt(c.current, locale)}</span>
        <span className="text-[11px] text-white/80">
          / {fmt(c.max, locale)} {k.unit}
        </span>
      </div>
      <Bar pct={pct} label={t.tickets.capacity.bar(pct)} dark />
      <div className="mt-3 flex items-center justify-between gap-3 text-[11px] text-white/80">
        <span className="flex min-w-0 items-center gap-1.5 truncate font-semibold">
          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-emerald-400" /> {gate ?? t.tickets.gatePending}
        </span>
        <span className="shrink-0">{t.tickets.capacity.gates(c.gates)}</span>
      </div>
    </section>
  );
}

/** Variante tarjeta blanca (teléfono). */
export async function CapacityCard({ capacity: c, gate }: { capacity: TicketCapacity; gate: string | null }) {
  const { locale, t } = await getPageDictionary();
  const pct = pctOf(c);
  const k = copy(c, t);
  return (
    <section aria-labelledby="aforo-movil" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 id="aforo-movil" className="flex items-center gap-1.5 text-[12px] font-bold text-ink">
          {c.live && <span aria-hidden="true" className="size-2 animate-pulse-dot rounded-full bg-emerald-500" />}
          {k.card}
        </h2>
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
          {pct}% {k.badge}
        </span>
      </div>
      <div className="mt-2 flex items-baseline justify-between">
        <span className="text-2xl font-extrabold text-ink">{fmt(c.current, locale)}</span>
        <span className="text-[11px] text-muted">{t.tickets.capacity.capacity(fmt(c.max, locale))}</span>
      </div>
      <div className="mt-1.5">
        <Bar pct={pct} label={t.tickets.capacity.bar(pct)} />
      </div>
      <p className="mt-2.5 text-[11px] text-muted">
        <strong className="text-ink">{gate ?? t.tickets.gatePending}</strong> · {t.tickets.capacity.gates(c.gates)}
      </p>
    </section>
  );
}
