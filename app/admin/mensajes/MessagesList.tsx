"use client";

import { useState, useTransition } from "react";
import type { ContactMessage } from "@/lib/services/admin";
import { Badge, Card, fmt } from "../_components/ui";
import { setMessageHandled } from "./actions";

type Filter = "pending" | "handled" | "all";

export default function MessagesList({ messages }: { messages: ContactMessage[] }) {
  const [filter, setFilter] = useState<Filter>("pending");
  const rows = messages.filter((m) => filter === "all" || (filter === "handled" ? m.handled : !m.handled));
  const filters: { id: Filter; label: string; count: number }[] = [
    { id: "pending", label: "Sin atender", count: messages.filter((m) => !m.handled).length },
    { id: "handled", label: "Atendidos", count: messages.filter((m) => m.handled).length },
    { id: "all", label: "Todos", count: messages.length },
  ];

  return (
    <Card>
      <div className="mb-4 flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition-colors ${
              filter === f.id ? "border-brand bg-brand text-white" : "border-slate-200 bg-slate-50 text-ink hover:bg-slate-100"
            }`}
          >
            {f.label} ({fmt(f.count)})
          </button>
        ))}
      </div>
      <ul className="space-y-3">
        {rows.map((m) => (
          <MessageItem key={m.id} message={m} />
        ))}
        {rows.length === 0 && (
          <li className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-[13px] text-muted">
            {messages.length === 0 ? "Aún no llegan mensajes desde el formulario de contacto." : "No hay mensajes en este filtro."}
          </li>
        )}
      </ul>
    </Card>
  );
}

function MessageItem({ message: m }: { message: ContactMessage }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const reply = `mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.topic}${m.ticketCode ? ` (${m.ticketCode})` : ""} · EventSmart`)}`;

  const toggle = () =>
    startTransition(async () => {
      setError(null);
      const res = await setMessageHandled(m.id, !m.handled);
      if (res.error) setError(res.error);
    });

  return (
    <li className={`rounded-xl border px-4 py-3.5 ${m.handled ? "border-slate-200 bg-slate-50/60" : "border-brand-border bg-brand-surface/40"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-[13px]">
            <strong className="text-ink">{m.name}</strong>
            <span className="text-muted">{m.email}</span>
            {m.hasAccount && <Badge tone="blue">Con cuenta</Badge>}
            {m.handled && <Badge tone="green">Atendido</Badge>}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            {m.topic}
            {m.ticketCode && (
              <>
                {" "}
                • Boleto <span className="font-mono font-bold text-ink">{m.ticketCode}</span>
              </>
            )}{" "}
            • {m.at}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <a href={reply} className="text-[11.5px] font-bold text-brand hover:underline">
            ✉ Responder
          </a>
          <button type="button" onClick={toggle} disabled={pending} className="cursor-pointer text-[11.5px] font-bold text-muted hover:text-ink disabled:cursor-wait disabled:opacity-60">
            {pending ? "Guardando…" : m.handled ? "Marcar pendiente" : "✓ Marcar atendido"}
          </button>
        </div>
      </div>
      <p className="mt-2 whitespace-pre-line text-[12.5px] leading-relaxed text-ink">{m.message}</p>
      {error && <p className="mt-1 text-[11px] font-semibold text-rose-600">{error}</p>}
    </li>
  );
}
