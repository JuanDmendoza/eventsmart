"use client";

import { useActionState, useState } from "react";
import { resetPassword } from "@/app/(auth)/actions";
import { AuthTitle } from "./AuthShell";
import { FormMessage, PasswordField, SubmitButton } from "./fields";

/** Paso 2 de la recuperación: llega con sesión desde el enlace del correo y elige la contraseña nueva. */
export default function ResetPasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(resetPassword, undefined);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const mismatch = confirm.length > 0 && confirm !== password;

  return (
    <>
      <AuthTitle lead="Nueva contraseña en" subtitle={`Elige una contraseña nueva para ${email}.`} />
      <form
        className="space-y-4"
        action={action}
        onSubmit={(e) => {
          if (password !== confirm) e.preventDefault();
        }}
      >
        <FormMessage state={state} />
        <PasswordField
          id="password"
          name="password"
          label="Contraseña nueva"
          placeholder="Mínimo 8 caracteres"
          autoComplete="new-password"
          minLength={8}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <div>
          <PasswordField
            id="confirm"
            name="confirm"
            label="Repite la contraseña"
            placeholder="••••••••••••"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
          {mismatch && <p className="mt-1 text-[11.5px] font-semibold text-rose-600">Las contraseñas no coinciden.</p>}
        </div>
        <SubmitButton pending={pending}>Guardar contraseña</SubmitButton>
      </form>
    </>
  );
}
