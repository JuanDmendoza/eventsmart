"use client";

import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { login, resendConfirmation } from "@/app/[lang]/(auth)/actions";
import { useT } from "@/components/i18n/I18nProvider";
import Link from "@/components/i18n/Link";
import Captcha from "@/components/ui/Captcha";
import { AuthTitle } from "./AuthTitle";
import { Divider, Field, FormMessage, GoogleButton, PasswordField, SubmitButton, icons, submitTo } from "./fields";

export default function LoginForm() {
  const t = useT();
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const [state, action, pending] = useActionState(login, undefined);
  // Errores del acceso con Google (vuelven por la URL desde /auth/callback).
  const oauthError = t.auth.oauthErrors[params.get("error") ?? ""];

  return (
    <>
      <AuthTitle lead={t.auth.loginLead} subtitle={t.auth.loginSubtitle} />
      <GoogleButton next={next} />
      <Divider>{t.auth.orEmail}</Divider>

      <form className="space-y-4" onSubmit={submitTo(action)}>
        <input type="hidden" name="next" value={next} />
        <FormMessage state={state ?? (oauthError ? { error: oauthError } : undefined)} />
        <Field
          id="email"
          name="email"
          label={t.common.emailLabel}
          icon={icons.mail}
          type="email"
          placeholder={t.common.emailPlaceholder}
          autoComplete="email"
          required
        />
        <div>
          <PasswordField id="password" name="password" label={t.auth.password} placeholder="••••••••••••" autoComplete="current-password" required />
          {/* Fuera del <label>: un enlace dentro de la etiqueta del campo se anunciaría como parte de su nombre. */}
          <p className="mt-1.5 text-right">
            <Link href="/recuperar" className="text-[11.5px] font-semibold text-brand hover:underline">
              {t.auth.forgot}
            </Link>
          </p>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-[12px] text-muted">
          <input type="checkbox" name="remember" className="size-3.5 accent-brand" />
          {t.auth.remember}
        </label>

        <Captcha resetKey={state} />
        <div className="pt-1">
          <SubmitButton pending={pending}>{t.auth.loginButton}</SubmitButton>
        </div>
      </form>

      {state?.unconfirmedEmail && <ResendConfirmation email={state.unconfirmedEmail} />}

      <p className="mt-5 text-center text-[12.5px] text-muted">
        {t.auth.noAccount}{" "}
        <Link href="/registro" className="font-bold text-brand hover:underline">
          {t.auth.registerFree}
        </Link>
      </p>
      <p className="mt-6 text-center text-[11px] text-muted">
        {t.auth.acceptPrefix}{" "}
        <Link href="/terminos" className="underline hover:text-ink">
          {t.auth.terms}
        </Link>{" "}
        {t.auth.and}{" "}
        <Link href="/privacidad" className="underline hover:text-ink">
          {t.auth.privacy}
        </Link>
      </p>
    </>
  );
}

/** Cuenta sin confirmar: permite pedir otra vez el correo de confirmación. */
function ResendConfirmation({ email }: { email: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(resendConfirmation, undefined);
  return (
    <form action={action} className="mt-3 space-y-2">
      <input type="hidden" name="email" value={email} />
      <FormMessage state={state} />
      {!state?.info && <Captcha resetKey={state} />}
      {!state?.info && (
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className="w-full cursor-pointer rounded-lg border border-slate-200 bg-white py-2.5 text-[12.5px] font-bold text-ink hover:bg-slate-50 disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? t.common.sending : t.auth.resend}
        </button>
      )}
    </form>
  );
}
