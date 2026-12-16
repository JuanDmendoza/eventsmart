"use client";

import { useState, useTransition } from "react";
import { setWaitlisted } from "@/app/[lang]/(public)/eventos/[slug]/actions";
import { useT } from "@/components/i18n/I18nProvider";

/** Anotarse (o salir) de la lista de espera de un evento agotado. */
export default function WaitlistButton({ eventId, slug, joined }: { eventId: string; slug: string; joined: boolean }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const toggle = () =>
    startTransition(async () => {
      setError(null);
      const res = await setWaitlisted(eventId, slug, !joined);
      if (res.error) setError(res.error);
    });

  return (
    <div className="mt-4 text-center">
      {joined ? (
        <>
          <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-[12.5px] font-semibold text-emerald-700">
            {t.event.waitlisted}
          </p>
          <button
            type="button"
            onClick={toggle}
            disabled={pending}
            className="mt-2 cursor-pointer text-[12px] font-bold text-muted hover:text-ink hover:underline disabled:cursor-wait disabled:opacity-60"
          >
            {pending ? t.event.leaving : t.event.leaveWaitlist}
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={toggle}
            disabled={pending}
            className="w-full cursor-pointer rounded-xl bg-brand py-3 text-[13px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
          >
            {pending ? t.event.joining : t.event.joinWaitlist}
          </button>
          <p className="mt-2 text-[11px] text-muted">{t.event.waitlistNote}</p>
        </>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[11.5px] font-semibold text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}
