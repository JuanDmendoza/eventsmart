"use client";

import { useState } from "react";
import type { MyTicket } from "@/lib/types";
import CancelTicketButton from "./CancelTicketButton";
import TransferTicketButton from "./TransferTicketButton";

function TicketRow({ t, past = false }: { t: MyTicket; past?: boolean }) {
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
            cancelled ? "bg-rose-50 text-rose-600" : past ? "bg-slate-100 text-muted" : "bg-brand-surface text-brand"
          }`}
        >
          {cancelled ? "Cancelado" : t.zone}
        </span>
        <span className="font-mono text-[11px] text-faint">{t.code}</span>
        {!past && t.transferable && <TransferTicketButton code={t.code} className="text-[11.5px]" />}
        {!past && t.cancellable && <CancelTicketButton code={t.code} className="text-[11.5px]" />}
      </div>
    </li>
  );
}

export default function TicketTabs({ active, past }: { active: MyTicket[]; past: MyTicket[] }) {
  const [tab, setTab] = useState<"activos" | "pasados">(active.length > 0 || past.length === 0 ? "activos" : "pasados");

  const tabClass = (on: boolean) =>
    `relative flex cursor-pointer items-center gap-1.5 pb-2 text-[12.5px] font-bold transition-colors ${
      on
        ? "text-brand after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded after:bg-brand"
        : "text-muted hover:text-ink"
    }`;

  const list = tab === "activos" ? active : past;

  return (
    <section>
      <div className="flex items-end justify-between border-b border-slate-200">
        <div className="flex items-center gap-6">
          <button type="button" className={tabClass(tab === "activos")} onClick={() => setTab("activos")}>
            Boletos Activos
            <span className="flex size-4 items-center justify-center rounded-full bg-brand text-[9px] text-white">{active.length}</span>
          </button>
          <button type="button" className={tabClass(tab === "pasados")} onClick={() => setTab("pasados")}>
            Boletos Pasados ({past.length})
          </button>
        </div>
      </div>

      {list.length > 0 ? (
        <ul className="mt-5 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {list.map((t) => (
            <TicketRow key={t.code} t={t} past={tab === "pasados"} />
          ))}
        </ul>
      ) : (
        <p className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-[12.5px] text-muted">
          {tab === "activos" ? "No tienes boletos activos." : "Aún no tienes boletos de eventos pasados."}
        </p>
      )}
    </section>
  );
}
