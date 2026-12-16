"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { sendContactMessage } from "@/app/[lang]/(public)/contacto/actions";
import { useT } from "@/components/i18n/I18nProvider";
import { contactTopics } from "./contactData";

const input =
  "w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-[13px] text-ink outline-none transition-all placeholder:text-faint focus:border-brand focus:ring-3 focus:ring-brand/12";

const FieldError = ({ id, children }: { id: string; children?: string }) =>
  children ? (
    <span id={id} className="mt-1 block text-[11.5px] font-semibold text-rose-700">
      {children}
    </span>
  ) : null;

/** Atributos de un campo con (o sin) error: lo marca como inválido y le asocia el mensaje. */
const invalid = (id: string, error?: string) => (error ? { "aria-invalid": true, "aria-describedby": id } : {});

export default function ContactForm() {
  // Cada "Enviar otro mensaje" monta un formulario nuevo, sin el estado del envío anterior.
  const [round, setRound] = useState(0);
  return <Form key={round} onReset={() => setRound((r) => r + 1)} />;
}

function Form({ onReset }: { onReset: () => void }) {
  const t = useT();
  const [state, action, sending] = useActionState(sendContactMessage, undefined);
  const f = state?.fields ?? {};
  // Tras enviar, el foco va al aviso de éxito (el formulario desaparece).
  const sentRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state?.sent) sentRef.current?.focus();
  }, [state?.sent]);

  if (state?.sent) {
    return (
      <div
        ref={sentRef}
        tabIndex={-1}
        role="status"
        className="flex flex-col items-center rounded-2xl border border-emerald-100 bg-emerald-50 px-6 py-12 text-center outline-none"
      >
        <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </span>
        <h3 className="mt-4 text-lg font-extrabold text-ink">{t.contact.sentTitle}</h3>
        <p className="mt-1 max-w-[320px] text-[13px] text-muted">{t.contact.sentText}</p>
        <button type="button" onClick={onReset} className="mt-5 cursor-pointer text-[13px] font-bold text-brand hover:underline">
          {t.contact.sendAnother}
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
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-[12.5px] font-semibold text-rose-700">
          {state.error}
        </p>
      )}

      {/* Trampa para bots: invisible y fuera del orden de tabulación. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] size-px opacity-0" />

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-bold text-ink">{t.common.fullName}</span>
          <input name="name" required maxLength={120} autoComplete="name" placeholder={t.contact.namePlaceholder} className={input} {...invalid("contact-name-error", f.name)} />
          <FieldError id="contact-name-error">{f.name}</FieldError>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-bold text-ink">{t.common.emailLabel}</span>
          <input
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            placeholder={t.common.emailPlaceholder}
            className={input}
            {...invalid("contact-email-error", f.email)}
          />
          <FieldError id="contact-email-error">{f.email}</FieldError>
        </label>
      </div>

      <label className="block">
        <span className="mb-1.5 block text-[12px] font-bold text-ink">{t.contact.topic}</span>
        {/* El valor enviado es el motivo en español (así lo guarda la base); el texto visible va traducido. */}
        <select name="topic" defaultValue={contactTopics[0]} className={input}>
          {contactTopics.map((topic) => (
            <option key={topic} value={topic}>
              {t.contact.topics[topic]}
            </option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="mb-1.5 block text-[12px] font-bold text-ink">
          {t.contact.ticketCode} <span className="font-medium text-muted">{t.common.optional}</span>
        </span>
        <input name="ticket" maxLength={40} placeholder="TKT-00000" className={`${input} font-mono`} {...invalid("contact-ticket-error", f.ticket)} />
        <FieldError id="contact-ticket-error">{f.ticket}</FieldError>
      </label>

      <label className="block">
        <span className="mb-1.5 block text-[12px] font-bold text-ink">{t.contact.message}</span>
        <textarea
          name="message"
          required
          maxLength={4000}
          rows={5}
          placeholder={t.contact.messagePlaceholder}
          className={`${input} resize-none`}
          {...invalid("contact-message-error", f.message)}
        />
        <FieldError id="contact-message-error">{f.message}</FieldError>
      </label>

      <button
        type="submit"
        disabled={sending}
        aria-busy={sending}
        className="w-full cursor-pointer rounded-lg bg-brand py-3 text-[13px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] transition-all hover:-translate-y-px hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
      >
        {sending ? t.common.sending : t.contact.send}
      </button>
    </form>
  );
}
