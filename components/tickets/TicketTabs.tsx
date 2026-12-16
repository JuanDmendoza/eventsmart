"use client";

import { useState, type KeyboardEvent } from "react";
import { useT } from "@/components/i18n/I18nProvider";
import type { MyTicket } from "@/lib/types";
import CancelTicketButton from "./CancelTicketButton";
import TransferTicketButton from "./TransferTicketButton";

type Tab = "activos" | "pasados";
const TABS: Tab[] = ["activos", "pasados"];

function TicketRow({ t, past = false }: { t: MyTicket; past?: boolean }) {
  const d = useT();
  const cancelled = t.status === "Cancelado";
  return (
    <li className="flex items-center justify-between gap-4 px-5 py-4">
      <div className="min-w-0">
        <p className="truncate text-[13.5px] font-extrabold text-ink">{t.event.name}</p>
        <p className="truncate text-[11.5px] text-muted">
          {t.event.dates} · {t.event.venue}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <span
          className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold ${
            cancelled ? "bg-rose-50 text-rose-700" : past ? "bg-slate-100 text-muted" : "bg-brand-surface text-brand"
          }`}
        >
          {cancelled ? d.tickets.cancelled : t.zone}
        </span>
        <span className="font-mono text-[11px] text-muted">{t.code}</span>
        {!past && t.transferable && <TransferTicketButton code={t.code} className="text-[11.5px]" />}
        {!past && t.cancellable && <CancelTicketButton code={t.code} className="text-[11.5px]" />}
      </div>
    </li>
  );
}

/** Pestañas accesibles (patrón WAI-ARIA tabs: flechas, Inicio y Fin mueven entre pestañas). */
export default function TicketTabs({ active, past }: { active: MyTicket[]; past: MyTicket[] }) {
  const d = useT();
  const [tab, setTab] = useState<Tab>(active.length > 0 || past.length === 0 ? "activos" : "pasados");

  const tabClass = (on: boolean) =>
    `relative flex cursor-pointer items-center gap-1.5 pb-2 text-[12.5px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
      on
        ? "text-brand after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded after:bg-brand"
        : "text-muted hover:text-ink"
    }`;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = TABS.indexOf(tab);
    const next =
      e.key === "ArrowRight" ? TABS[(i + 1) % TABS.length]
      : e.key === "ArrowLeft" ? TABS[(i - 1 + TABS.length) % TABS.length]
      : e.key === "Home" ? TABS[0]
      : e.key === "End" ? TABS[TABS.length - 1]
      : null;
    if (!next) return;
    e.preventDefault();
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  const list = tab === "activos" ? active : past;
  const tabProps = (id: Tab) => ({
    type: "button" as const,
    role: "tab",
    id: `tab-${id}`,
    "aria-selected": tab === id,
    "aria-controls": "panel-boletos",
    tabIndex: tab === id ? 0 : -1,
    className: tabClass(tab === id),
    onClick: () => setTab(id),
  });

  return (
    <section aria-label={d.tickets.listLabel}>
      <div className="flex items-end justify-between border-b border-slate-200">
        <div role="tablist" aria-label={d.tickets.listLabel} className="flex items-center gap-6" onKeyDown={onKeyDown}>
          <button {...tabProps("activos")}>
            {d.tickets.activeTab}
            <span className="flex size-4 items-center justify-center rounded-full bg-brand text-[9px] text-white">{active.length}</span>
          </button>
          <button {...tabProps("pasados")}>{d.tickets.pastTab(past.length)}</button>
        </div>
      </div>

      <div id="panel-boletos" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {list.length > 0 ? (
          <ul className="mt-5 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
            {list.map((t) => (
              <TicketRow key={t.code} t={t} past={tab === "pasados"} />
            ))}
          </ul>
        ) : (
          <p className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-[12.5px] text-muted">
            {tab === "activos" ? d.tickets.noActive : d.tickets.noPast}
          </p>
        )}
      </div>
    </section>
  );
}
