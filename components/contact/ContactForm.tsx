"use client";

import { startTransition, useActionState, useState } from "react";
import { sendContactMessage } from "@/app/(public)/contacto/actions";
import { contactTopics } from "./contactData";

const input =
  "w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-[13px] text-ink outline-none transition-all placeholder:text-faint focus:border-brand focus:ring-3 focus:ring-brand/12";

const FieldError = ({ children }: { children?: string }) => (children ? <span className="mt-1 block text-[11.5px] font-semibold text-rose-600">{children}</span> : null);

export default function ContactForm() {
  // Cada "Enviar otro mensaje" monta un formulario nuevo, sin el estado del envío anterior.
  const [round, setRound] = useState(0);
  return <Form key={round} onReset={() => setRound((r) => r + 1)} />;
}

function Form({ onReset }: { onReset: () => void }) {
  const [state, action, sending] = useActionState(sendContactMessage, undefined);
  const f = state?.fields ?? {};

  if (state?.sent) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-emerald-100 bg-emerald-50 px-6 py-12 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </span>
        <h3 className="mt-4 text-lg font-extrabold text-ink">¡Mensaje enviado!</h3>
        <p className="mt-1 max-w-[320px] text-[13px] text-muted">Te responderemos al correo que indicaste en menos de 24 horas.</p>
        <button type="button" onClick={onReset} className="mt-5 cursor-pointer text-[13px] font-bold text-brand hover:underline">
          Enviar otro mensaje
        </button>
      </div>
    );
  }

  return (
    <form
      // Envío manual: con action={…} React vacía el formulario y se perdería lo escrito si hay un error.
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      {state?.error && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-[12.5px] font-semibold text-rose-600">
          {state.error}
        </p>
      )}

      {/* Trampa para bots: invisible y fuera del orden de tabulación. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] size-px opacity-0" />

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-bold text-ink">Nombre completo</span>
          <input name="name" required maxLength={120} placeholder="Tu nombre" className={input} />
          <FieldError>{f.name}</FieldError>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-bold text-ink">Correo electrónico</span>
          <input name="email" type="email" required maxLength={254} placeholder="tu@correo.com" className={input} />
          <FieldError>{f.email}</FieldError>
        </label>
      </div>

      <label className="block">
        <span className="mb-1.5 block text-[12px] font-bold text-ink">Motivo</span>
        <select name="topic" defaultValue={contactTopics[0]} className={input}>
          {contactTopics.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="mb-1.5 block text-[12px] font-bold text-ink">
          Código de boleto <span className="font-medium text-faint">(opcional)</span>
        </span>
        <input name="ticket" maxLength={40} placeholder="TKT-00000" className={`${input} font-mono`} />
        <FieldError>{f.ticket}</FieldError>
      </label>

      <label className="block">
        <span className="mb-1.5 block text-[12px] font-bold text-ink">Mensaje</span>
        <textarea name="message" required maxLength={4000} rows={5} placeholder="Cuéntanos cómo podemos ayudarte…" className={`${input} resize-none`} />
        <FieldError>{f.message}</FieldError>
      </label>

      <button
        type="submit"
        disabled={sending}
        className="w-full cursor-pointer rounded-lg bg-brand py-3 text-[13px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] transition-all hover:-translate-y-px hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
      >
        {sending ? "Enviando…" : "Enviar mensaje"}
      </button>
    </form>
  );
}
