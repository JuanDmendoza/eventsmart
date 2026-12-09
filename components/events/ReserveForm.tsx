"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { reserveTickets } from "@/app/(public)/eventos/[slug]/actions";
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
  const [state, action, pending] = useActionState(reserveTickets, undefined);
  // Primer pase que aún tenga lugares (left null = sin tope propio).
  const [pass, setPass] = useState((passes.find((p) => p.left !== 0) ?? passes[0]).pass);
  const [qty, setQty] = useState(1);
  const offer = passes.find((p) => p.pass === pass) ?? passes[0];
  // Cantidad máxima: lo que le queda a la cuenta, sin pasar lo que queda del pase elegido.
  const maxQty = Math.max(1, offer.left === null ? remaining : Math.min(remaining, offer.left));

  if (state?.codes) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-5 text-center">
        <p className="text-[15px] font-extrabold text-emerald-700">¡Reserva confirmada!</p>
        <p className="mt-1 text-[12.5px] text-muted">
          {state.codes.length === 1 ? "Tu boleto ya está" : `Tus ${state.codes.length} boletos ya están`} en Mis Boletos con su código QR.
        </p>
        <ul className="mt-3 space-y-1 font-mono text-[14px] font-bold text-ink">
          {state.codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <Link
          href="/mis-boletos"
          className="mt-4 inline-block rounded-lg bg-brand px-4 py-2.5 text-[12.5px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] hover:bg-brand-dark"
        >
          Ver mis boletos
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
        <legend className="mb-2 text-[12px] font-bold text-ink">Tipo de pase</legend>
        <div className="space-y-2">
          {passes.map((p) => {
            const soldOut = p.left === 0;
            return (
              <label
                key={p.pass}
                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors ${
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
                      {soldOut ? " · Agotado" : p.left !== null && p.left <= 20 ? ` · Quedan ${p.left}` : ""}
                    </span>
                  </span>
                </span>
                <span className={`text-[13px] font-extrabold ${soldOut ? "text-muted line-through" : "text-ink"}`}>{formatPrice(p.price)}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <label className="block">
        <span className="mb-1.5 block text-[12px] font-bold text-ink">Cantidad</span>
        <select value={qty} onChange={(e) => setQty(Number(e.target.value))} className={`${inputCls} cursor-pointer`}>
          {Array.from({ length: maxQty }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n} {n === 1 ? "boleto" : "boletos"}
            </option>
          ))}
        </select>
      </label>

      {Array.from({ length: qty }, (_, i) => (
        <fieldset key={i} className="rounded-xl border border-slate-200 p-3.5">
          <legend className="px-1 text-[11.5px] font-bold text-muted">
            Titular del boleto {qty > 1 ? i + 1 : ""}
            {i === 0 ? " (tú)" : ""}
          </legend>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <input
              name={`holder_${i}_name`}
              required
              maxLength={120}
              defaultValue={i === 0 ? buyer.name : ""}
              placeholder="Nombre y apellido"
              aria-label={`Nombre del titular ${i + 1}`}
              className={inputCls}
            />
            <input
              name={`holder_${i}_doc`}
              required
              maxLength={20}
              defaultValue={i === 0 ? (buyer.doc ?? "") : ""}
              placeholder="Documento (cédula)"
              aria-label={`Documento del titular ${i + 1}`}
              className={`${inputCls} font-mono`}
            />
          </div>
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-[12px] text-ink">
            <input type="checkbox" name={`holder_${i}_adult`} defaultChecked className="size-4 accent-brand" /> Mayor de edad (+18)
          </label>
        </fieldset>
      ))}

      <div className="flex items-center justify-between border-t border-slate-100 pt-3">
        <span className="text-[12.5px] font-semibold text-muted">Total</span>
        <span className="text-[18px] font-extrabold text-ink">{formatPrice(offer.price * qty)}</span>
      </div>

      <Captcha resetKey={state} />

      <button
        type="submit"
        disabled={pending}
        className="w-full cursor-pointer rounded-xl bg-brand py-3.5 text-[13.5px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] transition-colors hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Reservando…" : offer.price === 0 ? "Reservar gratis" : "Reservar boletos"}
      </button>

      <p className="text-center text-[11px] leading-relaxed text-faint">
        {offer.price > 0 && "El pago se realiza en taquilla presentando tu boleto. "}
        {userCancellable ? "Puedes cancelar tus boletos sin usar hasta el día anterior al evento." : "Este evento no admite cancelaciones."}
      </p>
    </form>
  );
}
