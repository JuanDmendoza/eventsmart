"use client";

import { useState } from "react";
import { contactTopics } from "./contactData";

const input =
  "w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-[13px] text-ink outline-none transition-all placeholder:text-faint focus:border-brand focus:ring-3 focus:ring-brand/12";

export default function ContactForm() {
  const [sent, setSent] = useState(false);

  // Sin backend aún: solo simula el envío.
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSent(true);
  }

  if (sent) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-emerald-100 bg-emerald-50 px-6 py-12 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </span>
        <h3 className="mt-4 text-lg font-extrabold text-ink">¡Mensaje enviado!</h3>
        <p className="mt-1 max-w-[320px] text-[13px] text-muted">Te responderemos al correo que indicaste en menos de 24 horas.</p>
        <button type="button" onClick={() => setSent(false)} className="mt-5 cursor-pointer text-[13px] font-bold text-brand hover:underline">
          Enviar otro mensaje
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-bold text-ink">Nombre completo</span>
          <input name="name" required placeholder="Tu nombre" className={input} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-bold text-ink">Correo electrónico</span>
          <input name="email" type="email" required placeholder="tu@correo.com" className={input} />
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
        <input name="ticket" placeholder="TKT-00000" className={`${input} font-mono`} />
      </label>

      <label className="block">
        <span className="mb-1.5 block text-[12px] font-bold text-ink">Mensaje</span>
        <textarea name="message" required rows={5} placeholder="Cuéntanos cómo podemos ayudarte…" className={`${input} resize-none`} />
      </label>

      <button
        type="submit"
        className="w-full cursor-pointer rounded-lg bg-brand py-3 text-[13px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] transition-all hover:-translate-y-px hover:bg-brand-dark"
      >
        Enviar mensaje
      </button>
    </form>
  );
}
