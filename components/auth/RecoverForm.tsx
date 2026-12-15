"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { requestPasswordReset } from "@/app/(auth)/actions";
import Captcha from "@/components/ui/Captcha";
import { AuthTitle } from "./AuthShell";
import { Field, FormMessage, SubmitButton, icons, submitTo } from "./fields";

/** Paso 1 de la recuperación: pedir el enlace por correo. */
export default function RecoverForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);
  const expired = useSearchParams().get("error") === "link";

  return (
    <>
      <AuthTitle lead="Recupera tu acceso a" subtitle="Escribe el correo de tu cuenta y te enviaremos un enlace para crear una contraseña nueva." />
      <form className="space-y-4" onSubmit={submitTo(action)}>
        <FormMessage state={state ?? (expired ? { error: "El enlace no es válido o ya venció. Pide uno nuevo." } : undefined)} />
        <Field id="email" name="email" label="Correo electrónico" icon={icons.mail} type="email" placeholder="tu@correo.com" autoComplete="email" required />
        <Captcha resetKey={state} />
        <SubmitButton pending={pending}>Enviar enlace</SubmitButton>
      </form>
      <p className="mt-5 text-center text-[12.5px] text-muted">
        ¿La recordaste?{" "}
        <Link href="/login" className="font-bold text-brand hover:underline">
          Inicia sesión
        </Link>
      </p>
    </>
  );
}
