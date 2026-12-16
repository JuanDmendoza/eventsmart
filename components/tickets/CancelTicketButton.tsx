"use client";

import { useState, useTransition } from "react";
import { cancelMyTicket } from "@/app/[lang]/mis-boletos/actions";
import { useT } from "@/components/i18n/I18nProvider";

/** Cancela un boleto propio tras confirmar. Libera el lugar para otra persona. */
export default function CancelTicketButton({ code, className = "" }: { code: string; className?: string }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        disabled={pending}
        aria-label={t.tickets.cancelFor(code)}
        aria-busy={pending}
        onClick={() => {
          if (!window.confirm(t.tickets.cancelConfirm(code))) return;
          setError(null);
          startTransition(async () => {
            const res = await cancelMyTicket(code);
            if (res.error) setError(res.error);
          });
        }}
        className={`cursor-pointer font-bold text-rose-700 transition-colors hover:text-rose-800 hover:underline disabled:cursor-wait disabled:opacity-60 ${className}`}
      >
        {pending ? t.tickets.cancelling : t.tickets.cancel}
      </button>
      {error && (
        <span role="alert" className="mt-1 text-[11px] font-semibold text-rose-700">
          {error}
        </span>
      )}
    </span>
  );
}
