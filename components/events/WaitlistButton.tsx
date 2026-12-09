"use client";

import { useState, useTransition } from "react";
import { setWaitlisted } from "@/app/(public)/eventos/[slug]/actions";

/** Anotarse (o salir) de la lista de espera de un evento agotado. */
export default function WaitlistButton({ eventId, slug, joined }: { eventId: string; slug: string; joined: boolean }) {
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
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-[12.5px] font-semibold text-emerald-700">
            Estás en la lista de espera. Si se libera un lugar te avisaremos por correo (una vez).
          </p>
          <button
            type="button"
            onClick={toggle}
            disabled={pending}
            className="mt-2 cursor-pointer text-[12px] font-bold text-muted hover:text-ink hover:underline disabled:cursor-wait disabled:opacity-60"
          >
            {pending ? "Saliendo…" : "Salir de la lista de espera"}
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
            {pending ? "Anotando…" : "Avisarme si se libera un lugar"}
          </button>
          <p className="mt-2 text-[11px] text-faint">Te escribimos si alguien cancela. El lugar es de quien reserve primero.</p>
        </>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[11.5px] font-semibold text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
