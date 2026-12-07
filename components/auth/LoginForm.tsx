"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { login } from "@/app/(auth)/actions";
import { AuthTitle } from "./AuthShell";
import { Divider, Field, FormMessage, GoogleButton, PasswordField, SubmitButton, icons } from "./fields";

const OAUTH_ERRORS: Record<string, string> = {
  google: "No se pudo iniciar sesión con Google. Intenta de nuevo o usa tu correo.",
  inactive: "Tu cuenta está desactivada. Escríbenos desde Contacto si crees que es un error.",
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

      <form className="space-y-4" action={action}>
        <input type="hidden" name="next" value={next} />
        <FormMessage state={state ?? (oauthError ? { error: oauthError } : undefined)} />
        <Field id="email" name="email" label="Correo electrónico" icon={icons.mail} type="email" placeholder="tu@correo.com" autoComplete="email" required />
        <PasswordField id="password" name="password" label="Contraseña" placeholder="••••••••••••" autoComplete="current-password" required />

        <label className="flex cursor-pointer items-center gap-2 text-[12px] text-muted">
          <input type="checkbox" name="remember" className="size-3.5 accent-brand" />
          Recordarme por 30 días
        </label>

        <div className="pt-1">
          <SubmitButton pending={pending}>Iniciar Sesión</SubmitButton>
        </div>
      </form>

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
