"use client";

import { useState } from "react";
import { activeTicket, pastTickets } from "./data";

export default function TicketTabs() {
  const [tab, setTab] = useState<"activos" | "pasados">("activos");

  const tabClass = (active: boolean) =>
    `relative flex cursor-pointer items-center gap-1.5 pb-2 text-[12.5px] font-bold transition-colors ${
      active
        ? "text-brand after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded after:bg-brand"
        : "text-muted hover:text-ink"
    }`;

  return (
    <section>
      <div className="flex items-end justify-between border-b border-slate-200">
        <div className="flex items-center gap-6">
          <button type="button" className={tabClass(tab === "activos")} onClick={() => setTab("activos")}>
            Boletos Activos
            <span className="flex size-4 items-center justify-center rounded-full bg-brand text-[9px] text-white">1</span>
          </button>
          <button type="button" className={tabClass(tab === "pasados")} onClick={() => setTab("pasados")}>
            Boletos Pasados ({pastTickets.length})
          </button>
        </div>
      </div>

      {tab === "activos" ? (
        <ul className="mt-5 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          <li className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-[13.5px] font-extrabold text-ink">{activeTicket.name}</p>
              <p className="text-[11.5px] text-muted">
                {activeTicket.date} · {activeTicket.venue}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-brand-surface px-2.5 py-1 text-[10.5px] font-bold text-brand">{activeTicket.zone}</span>
              <span className="font-mono text-[11px] text-faint">{activeTicket.id}</span>
            </div>
          </li>
        </ul>
      ) : (
        <ul className="mt-5 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {pastTickets.map((p) => (
            <li key={p.id} className="flex items-center justify-between px-5 py-4">
              <div>
                <p className="text-[13.5px] font-extrabold text-ink">{p.name}</p>
                <p className="text-[11.5px] text-muted">
                  {p.date} · {p.venue}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10.5px] font-bold text-muted">{p.zone}</span>
                <span className="font-mono text-[11px] text-faint">{p.id}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
