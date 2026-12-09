"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useState } from "react";
import { transferMyTicket } from "@/app/mis-boletos/actions";

const inputCls =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[13px] text-ink outline-none transition-colors placeholder:text-faint focus:border-brand focus:ring-3 focus:ring-brand/12";

/**
 * Transfiere un boleto sin usar a otra cuenta: correo de la cuenta, nombre y documento de quien irá.
 * El boleto cambia de código, así que el QR anterior deja de valer.
 */
export default function TransferTicketButton({ code, className = "" }: { code: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`cursor-pointer font-bold text-brand transition-colors hover:text-brand-dark hover:underline ${className}`}
      >
        Transferir boleto
      </button>
      {open && <TransferDialog code={code} onClose={() => setOpen(false)} />}
    </>
  );
}

function TransferDialog({ code, onClose }: { code: string; onClose: () => void }) {
  const [state, action, pending] = useActionState(transferMyTicket, undefined);
  const router = useRouter();

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby={`transfer-${code}`}>
      <div className="w-full max-w-md rounded-2xl bg-white p-5 text-left shadow-xl">
        <h2 id={`transfer-${code}`} className="text-[16px] font-extrabold text-ink">
          Transferir boleto <span className="font-mono">{code}</span>
        </h2>

        {state?.code ? (
          <div className="mt-4">
            <p className="rounded-lg bg-emerald-50 px-3 py-3 text-[12.5px] font-semibold text-emerald-700">
              Listo: el boleto ya está en la cuenta de {state.to}, con un QR nuevo. El QR que tenías dejó de valer.
            </p>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  router.refresh(); // el boleto ya no es tuyo: desaparece de la lista
                }}
                className="cursor-pointer rounded-lg bg-brand px-4 py-2.5 text-[12.5px] font-bold text-white hover:bg-brand-dark"
              >
                Cerrar
              </button>
            </div>
          </div>
        ) : (
          // Envío manual: con action={…} React vacía el formulario y se perdería lo escrito si hay un error.
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              startTransition(() => action(fd));
            }}
            className="mt-3 space-y-3"
          >
            <p className="text-[12px] leading-relaxed text-muted">
              La persona debe tener una cuenta en EventSmart. El boleto pasa a su nombre con un código y un QR nuevos, y desaparece de tu cuenta. No se
              puede deshacer.
            </p>
            <input type="hidden" name="code" value={code} />
            {state?.error && (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12.5px] font-semibold text-rose-600">
                {state.error}
              </p>
            )}
            <label className="block">
              <span className="mb-1 block text-[12px] font-bold text-ink">Correo de su cuenta</span>
              <input name="email" type="email" required maxLength={254} placeholder="persona@correo.com" className={inputCls} autoFocus />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-bold text-ink">Nombre de quien usará el boleto</span>
              <input name="name" required maxLength={120} placeholder="Nombre y apellido" className={inputCls} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-bold text-ink">Documento</span>
              <input name="doc" required maxLength={20} placeholder="Cédula" className={`${inputCls} font-mono`} />
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={onClose} className="cursor-pointer rounded-lg border border-slate-200 px-4 py-2.5 text-[12.5px] font-bold text-ink hover:bg-slate-50">
                Cancelar
              </button>
              <button
                type="submit"
                disabled={pending}
                className="cursor-pointer rounded-lg bg-brand px-4 py-2.5 text-[12.5px] font-bold text-white hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
              >
                {pending ? "Transfiriendo…" : "Transferir"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
