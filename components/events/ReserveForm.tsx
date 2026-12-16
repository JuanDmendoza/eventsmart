"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { reserveTickets } from "@/app/[lang]/(public)/eventos/[slug]/actions";
import { useLocale, useT } from "@/components/i18n/I18nProvider";
import Link from "@/components/i18n/Link";
import Captcha from "@/components/ui/Captcha";
import { formatPrice } from "@/lib/passes";
import type { PublicPass } from "@/lib/types";

const inputCls =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[13px] text-ink outline-none transition-colors placeholder:text-faint focus:border-brand focus:ring-3 focus:ring-brand/12";

type Props = {
  eventId: string;
  slug: string;
  passes: PublicPass[];
  /** Cuántos boletos más puede reservar esta cuenta (máximo por cuenta − los que ya tiene, sin pasar el aforo libre). */
  remaining: number;
  buyer: { name: string; doc: string | null };
  userCancellable: boolean;
};

/** Reserva de boletos: pase, cantidad y titular de cada boleto (el primero, quien compra). */
export default function ReserveForm({ eventId, slug, passes, remaining, buyer, userCancellable }: Props) {
  const t = useT();
  const locale = useLocale();
  const [state, action, pending] = useActionState(reserveTickets, undefined);
  // Tras reservar, el foco va a la confirmación (si no, quedaría en un botón que ya no existe).
  const doneRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state?.codes) doneRef.current?.focus();
  }, [state?.codes]);
  // Primer pase que aún tenga lugares (left null = sin tope propio).
  const [pass, setPass] = useState((passes.find((p) => p.left !== 0) ?? passes[0]).pass);
  const [qty, setQty] = useState(1);
  const offer = passes.find((p) => p.pass === pass) ?? passes[0];
  // Cantidad máxima: lo que le queda a la cuenta, sin pasar lo que queda del pase elegido.
  const maxQty = Math.max(1, offer.left === null ? remaining : Math.min(remaining, offer.left));

  if (state?.codes) {
    return (
      <div ref={doneRef} tabIndex={-1} role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-5 text-center outline-none">
        <p className="text-[15px] font-extrabold text-emerald-700">{t.event.confirmed}</p>
        <p className="mt-1 text-[12.5px] text-muted">{t.event.confirmedText(state.codes.length)}</p>
        <ul className="mt-3 space-y-1 font-mono text-[14px] font-bold text-ink">
          {state.codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <Link
          href="/mis-boletos"
          className="mt-4 inline-block rounded-lg bg-brand px-4 py-2.5 text-[12.5px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] hover:bg-brand-dark"
        >
          {t.event.seeMyTickets}
        </Link>
      </div>
    );
  }

  return (
    // Envío manual: con action={…} React vacía el formulario y se perdería lo escrito si hay un error.
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
      className="space-y-4"
    >
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="qty" value={qty} />

      {state?.error && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12.5px] font-semibold text-rose-600">
          {state.error}
        </p>
      )}

      <fieldset>
        <legend className="mb-2 text-[12px] font-bold text-ink">{t.event.passType}</legend>
        <div className="space-y-2">
          {passes.map((p) => {
            const soldOut = p.left === 0;
            return (
              <label
                key={p.pass}
                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-brand ${
                  soldOut
                    ? "cursor-not-allowed border-slate-200 bg-slate-50 opacity-60"
                    : p.pass === pass
                      ? "cursor-pointer border-brand bg-brand-surface"
                      : "cursor-pointer border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="radio"
                    name="pass"
                    value={p.pass}
                    checked={p.pass === pass}
                    disabled={soldOut}
                    onChange={() => {
                      setPass(p.pass);
                      setQty(1);
                    }}
                    className="accent-brand"
                  />
                  <span>
                    <span className="block text-[13px] font-extrabold text-ink">{p.pass}</span>
                    <span className="block text-[11px] text-muted">
                      {p.zone}
                      {soldOut ? t.event.passSoldOut : p.left !== null && p.left <= 20 ? t.event.passLeft(p.left) : ""}
                    </span>
                  </span>
                </span>
                <span className={`text-[13px] font-extrabold ${soldOut ? "text-muted line-through" : "text-ink"}`}>{formatPrice(p.price, locale)}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <label className="block">
        <span className="mb-1.5 block text-[12px] font-bold text-ink">{t.event.quantity}</span>
        <select value={qty} onChange={(e) => setQty(Number(e.target.value))} className={`${inputCls} cursor-pointer`}>
          {Array.from({ length: maxQty }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {t.event.tickets(n)}
            </option>
          ))}
        </select>
      </label>

      {Array.from({ length: qty }, (_, i) => (
        <fieldset key={i} className="rounded-xl border border-slate-200 p-3.5">
          <legend className="px-1 text-[11.5px] font-bold text-muted">{t.event.holder(qty > 1 ? i + 1 : null, i === 0)}</legend>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <input
              name={`holder_${i}_name`}
              required
              maxLength={120}
              defaultValue={i === 0 ? buyer.name : ""}
              autoComplete={i === 0 ? "name" : "off"}
              placeholder={t.common.namePlaceholder}
              aria-label={t.event.holderName(i + 1)}
              className={inputCls}
            />
            <input
              name={`holder_${i}_doc`}
              required
              maxLength={20}
              defaultValue={i === 0 ? (buyer.doc ?? "") : ""}
              placeholder={t.common.documentId}
              aria-label={t.event.holderDoc(i + 1)}
              className={`${inputCls} font-mono`}
            />
          </div>
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-[12px] text-ink">
            <input type="checkbox" name={`holder_${i}_adult`} defaultChecked className="size-4 accent-brand" /> {t.event.adult}
          </label>
        </fieldset>
      ))}

      <div className="flex items-center justify-between border-t border-slate-100 pt-3">
        <span className="text-[12.5px] font-semibold text-muted">{t.event.total}</span>
        <span className="text-[18px] font-extrabold text-ink" aria-live="polite">
          {formatPrice(offer.price * qty, locale)}
        </span>
      </div>

      <Captcha resetKey={state} />

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="w-full cursor-pointer rounded-xl bg-brand py-3.5 text-[13.5px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] transition-colors hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? t.event.reserving : offer.price === 0 ? t.event.reserveFree : t.event.reserve}
      </button>

      <p className="text-center text-[11px] leading-relaxed text-muted">
        {offer.price > 0 && t.event.payAtBox}
        {userCancellable ? t.event.cancellable : t.event.notCancellable}
      </p>
    </form>
  );
}
