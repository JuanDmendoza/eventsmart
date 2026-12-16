"use client";

import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { requestPasswordReset } from "@/app/[lang]/(auth)/actions";
import { useT } from "@/components/i18n/I18nProvider";
import Link from "@/components/i18n/Link";
import Captcha from "@/components/ui/Captcha";
import { AuthTitle } from "./AuthTitle";
import { Field, FormMessage, SubmitButton, icons, submitTo } from "./fields";

/** Paso 1 de la recuperación: pedir el enlace por correo. */
export default function RecoverForm() {
  const t = useT();
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);
  const expired = useSearchParams().get("error") === "link";

  return (
    <>
      <AuthTitle lead={t.auth.recoverLead} subtitle={t.auth.recoverSubtitle} />
      <form className="space-y-4" onSubmit={submitTo(action)}>
        <FormMessage state={state ?? (expired ? { error: t.auth.recoverExpired } : undefined)} />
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
        <Captcha resetKey={state} />
        <SubmitButton pending={pending}>{t.auth.sendLink}</SubmitButton>
      </form>
      <p className="mt-5 text-center text-[12.5px] text-muted">
        {t.auth.remembered}{" "}
        <Link href="/login" className="font-bold text-brand hover:underline">
          {t.auth.signIn}
        </Link>
      </p>
    </>
  );
}
