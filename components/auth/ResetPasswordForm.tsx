"use client";

import { useActionState, useState } from "react";
import { resetPassword } from "@/app/[lang]/(auth)/actions";
import { useT } from "@/components/i18n/I18nProvider";
import { AuthTitle } from "./AuthTitle";
import { FormMessage, PasswordField, SubmitButton, submitTo } from "./fields";

/** Paso 2 de la recuperación: llega con sesión desde el enlace del correo y elige la contraseña nueva. */
export default function ResetPasswordForm({ email }: { email: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(resetPassword, undefined);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const mismatch = confirm.length > 0 && confirm !== password;

  return (
    <>
      <AuthTitle lead={t.auth.resetLead} subtitle={t.auth.resetSubtitle(email)} />
      <form className="space-y-4" onSubmit={submitTo(action, () => password === confirm)}>
        <FormMessage state={state} />
        <PasswordField
          id="password"
          name="password"
          label={t.auth.newPassword}
          placeholder={t.auth.minChars}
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
            label={t.auth.repeatPassword}
            placeholder="••••••••••••"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={mismatch || undefined}
            aria-describedby={mismatch ? "confirm-error" : undefined}
          />
          {mismatch && (
            <p id="confirm-error" className="mt-1 text-[11.5px] font-semibold text-rose-600">
              {t.common.passwordMismatch}
            </p>
          )}
        </div>
        <SubmitButton pending={pending}>{t.auth.savePassword}</SubmitButton>
      </form>
    </>
  );
}
