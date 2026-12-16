"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { transferMyTicket } from "@/app/[lang]/mis-boletos/actions";
import { useT } from "@/components/i18n/I18nProvider";

const inputCls =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[13px] text-ink outline-none transition-colors placeholder:text-muted focus:border-brand focus:ring-3 focus:ring-brand/12";

/**
 * Transfiere un boleto sin usar a otra cuenta: correo de la cuenta, nombre y documento de quien irá.
 * El boleto cambia de código, así que el QR anterior deja de valer.
 */
export default function TransferTicketButton({ code, className = "" }: { code: string; className?: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={opener}
        type="button"
        aria-haspopup="dialog"
        aria-label={t.tickets.transferFor(code)}
        onClick={() => setOpen(true)}
        className={`cursor-pointer font-bold text-brand transition-colors hover:text-brand-dark hover:underline ${className}`}
      >
        {t.tickets.transfer}
      </button>
      {open && (
        <TransferDialog
          code={code}
          onClose={() => {
            setOpen(false);
            opener.current?.focus(); // el foco vuelve a quien abrió el diálogo
          }}
        />
      )}
    </>
  );
}

function TransferDialog({ code, onClose }: { code: string; onClose: () => void }) {
  const t = useT();
  const [state, action, pending] = useActionState(transferMyTicket, undefined);
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const done = !!state?.code;

  // <dialog> nativo en modo modal: atrapa el foco, vuelve inerte el resto de la página y cierra con Escape.
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    return () => el?.close();
  }, []);

  const close = () => {
    if (done) router.refresh(); // el boleto ya no es tuyo: desaparece de la lista
    // Primero se cierra el modal: mientras está abierto el resto de la página es inerte
    // y el foco no podría volver al botón que lo abrió.
    dialog.current?.close();
    onClose();
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`transfer-${code}`}
      onCancel={(e) => {
        e.preventDefault(); // Escape: cerramos nosotros para devolver el foco y refrescar si hace falta
        if (!pending) close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !pending) close(); // clic en el fondo
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-0 text-left shadow-xl backdrop:bg-ink/40 max-sm:mb-4"
    >
      <div className="p-5">
        <h2 id={`transfer-${code}`} className="text-[16px] font-extrabold text-ink">
          {t.tickets.transfer} <span className="font-mono">{code}</span>
        </h2>

        {done ? (
          <div className="mt-4">
            <p role="status" className="rounded-lg bg-emerald-50 px-3 py-3 text-[12.5px] font-semibold text-emerald-800">
              {t.tickets.transferDone(state.to ?? "")}
            </p>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                autoFocus
                onClick={close}
                className="cursor-pointer rounded-lg bg-brand px-4 py-2.5 text-[12.5px] font-bold text-white hover:bg-brand-dark"
              >
                {t.common.close}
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
            aria-describedby={`transfer-intro-${code}`}
            className="mt-3 space-y-3"
          >
            <p id={`transfer-intro-${code}`} className="text-[12px] leading-relaxed text-muted">
              {t.tickets.transferIntro}
            </p>
            <input type="hidden" name="code" value={code} />
            {state?.error && (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12.5px] font-semibold text-rose-700">
                {state.error}
              </p>
            )}
            <label className="block">
              <span className="mb-1 block text-[12px] font-bold text-ink">{t.tickets.transferEmail}</span>
              <input
                name="email"
                type="email"
                required
                maxLength={254}
                autoComplete="off"
                placeholder={t.tickets.transferEmailPlaceholder}
                className={inputCls}
                autoFocus
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-bold text-ink">{t.tickets.transferName}</span>
              <input name="name" required maxLength={120} autoComplete="off" placeholder={t.common.namePlaceholder} className={inputCls} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-bold text-ink">{t.common.document}</span>
              <input
                name="doc"
                required
                maxLength={20}
                autoComplete="off"
                placeholder={t.common.documentPlaceholder}
                className={`${inputCls} font-mono`}
              />
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={close}
                disabled={pending}
                className="cursor-pointer rounded-lg border border-slate-200 px-4 py-2.5 text-[12.5px] font-bold text-ink hover:bg-slate-50"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={pending}
                aria-busy={pending}
                className="cursor-pointer rounded-lg bg-brand px-4 py-2.5 text-[12.5px] font-bold text-white hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
              >
                {pending ? t.tickets.transferring : t.tickets.transferButton}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
