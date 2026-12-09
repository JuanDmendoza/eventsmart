"use client";

import { useState, useTransition } from "react";
import { cancelMyTicket } from "@/app/mis-boletos/actions";

/** Cancela un boleto propio tras confirmar. Libera el lugar para otra persona. */
export default function CancelTicketButton({ code, className = "" }: { code: string; className?: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(`¿Cancelar el boleto ${code}? Esta acción no se puede deshacer y el lugar queda libre para otra persona.`)) return;
          setError(null);
          startTransition(async () => {
            const res = await cancelMyTicket(code);
            if (res.error) setError(res.error);
          });
        }}
        className={`cursor-pointer font-bold text-rose-600 transition-colors hover:text-rose-700 hover:underline disabled:cursor-wait disabled:opacity-60 ${className}`}
      >
        {pending ? "Cancelando…" : "Cancelar boleto"}
      </button>
      {error && (
        <span role="alert" className="mt-1 text-[11px] font-semibold text-rose-600">
          {error}
        </span>
      )}
    </span>
  );
}
