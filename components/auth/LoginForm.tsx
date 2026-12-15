"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { login, resendConfirmation } from "@/app/(auth)/actions";
import Captcha from "@/components/ui/Captcha";
import { AuthTitle } from "./AuthShell";
import { Divider, Field, FormMessage, GoogleButton, PasswordField, SubmitButton, icons, submitTo } from "./fields";

const OAUTH_ERRORS: Record<string, string> = {
  google: "No se pudo iniciar sesión con Google. Intenta de nuevo o usa tu correo.",
  inactive: "Tu cuenta está desactivada. Escríbenos desde Contacto si crees que es un error.",
  link: "El enlace no es válido o ya venció (o lo abriste en otro navegador). Inicia sesión o pide uno nuevo.",
};

export default function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const [state, action, pending] = useActionState(login, undefined);
  // Errores del acceso con Google (vuelven por la URL desde /auth/callback).
  const oauthError = OAUTH_ERRORS[params.get("error") ?? ""];

  return (
    <>
      <AuthTitle lead="Inicia sesión en" subtitle="Ingresa tus datos para acceder a tus boletos y eventos" />
      <GoogleButton next={next} />
      <Divider>O continúa con tu correo</Divider>

      <form className="space-y-4" onSubmit={submitTo(action)}>
        <input type="hidden" name="next" value={next} />
        <FormMessage state={state ?? (oauthError ? { error: oauthError } : undefined)} />
        <Field id="email" name="email" label="Correo electrónico" icon={icons.mail} type="email" placeholder="tu@correo.com" autoComplete="email" required />
        <PasswordField
          id="password"
          name="password"
          label={
            <>
              Contraseña
              <Link href="/recuperar" className="text-[11.5px] font-semibold text-brand hover:underline">
                ¿Olvidaste tu contraseña?
              </Link>
            </>
          }
          placeholder="••••••••••••"
          autoComplete="current-password"
          required
        />

        <label className="flex cursor-pointer items-center gap-2 text-[12px] text-muted">
          <input type="checkbox" name="remember" className="size-3.5 accent-brand" />
          Recordarme por 30 días
        </label>

        <Captcha resetKey={state} />
        <div className="pt-1">
          <SubmitButton pending={pending}>Iniciar Sesión</SubmitButton>
        </div>
      </form>

      {state?.unconfirmedEmail && <ResendConfirmation email={state.unconfirmedEmail} />}

      <p className="mt-5 text-center text-[12.5px] text-muted">
        ¿No tienes una cuenta?{" "}
        <Link href="/registro" className="font-bold text-brand hover:underline">
          Regístrate gratis
        </Link>
      </p>
      <p className="mt-6 text-center text-[11px] text-faint">
        Al continuar, aceptas nuestros{" "}
        <Link href="/terminos" className="underline hover:text-ink">
          Términos de Servicio
        </Link>{" "}
        y{" "}
        <Link href="/privacidad" className="underline hover:text-ink">
          Privacidad
        </Link>
      </p>
    </>
  );
}

/** Cuenta sin confirmar: permite pedir otra vez el correo de confirmación. */
function ResendConfirmation({ email }: { email: string }) {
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
          className="w-full cursor-pointer rounded-lg border border-slate-200 bg-white py-2.5 text-[12.5px] font-bold text-ink hover:bg-slate-50 disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? "Enviando…" : "Reenviar correo de confirmación"}
        </button>
      )}
    </form>
  );
}
