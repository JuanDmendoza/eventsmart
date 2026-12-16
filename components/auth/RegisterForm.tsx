"use client";

import { useActionState, useState } from "react";
import { register } from "@/app/[lang]/(auth)/actions";
import { useT } from "@/components/i18n/I18nProvider";
import Link from "@/components/i18n/Link";
import Captcha from "@/components/ui/Captcha";
import { AuthTitle } from "./AuthTitle";
import { Divider, Field, FormMessage, GoogleButton, PasswordField, SubmitButton, icons, submitTo } from "./fields";

function strength(pw: string) {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return Math.max(1, score);
}

const levels = [
  { text: "", bar: "" },
  { text: "text-rose-600", bar: "bg-rose-400" },
  { text: "text-amber-700", bar: "bg-amber-400" },
  { text: "text-emerald-700", bar: "bg-emerald-400" },
  { text: "text-emerald-700", bar: "bg-emerald-500" },
];

export default function RegisterForm() {
  const t = useT();
  const [state, action, pending] = useActionState(register, undefined);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const score = strength(password);
  const level = levels[score];
  const label = t.auth.strength[score];
  const matches = confirm.length > 0 && confirm === password;
  const mismatch = confirm.length > 0 && confirm !== password;

  return (
    <>
      <AuthTitle lead={t.auth.registerLead} subtitle={t.auth.registerSubtitle} />
      <GoogleButton />
      <Divider>{t.auth.orRegisterEmail}</Divider>

      <form className="space-y-3.5" onSubmit={submitTo(action, () => password === confirm)}>
        <FormMessage state={state} />
        <Field id="name" name="name" label={t.common.fullName} icon={icons.user} placeholder={t.auth.namePlaceholder} autoComplete="name" required />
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
          <PasswordField
            id="password"
            name="password"
            label={
              <>
                {t.auth.password}
                {score > 0 && (
                  <span className={`text-[11px] font-bold ${level.text}`} aria-hidden="true">
                    ● {label}
                  </span>
                )}
              </>
            }
            placeholder="••••••••••••"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby="password-strength"
            required
            minLength={8}
          />
          {/* La barra es solo visual; el nivel se anuncia en texto (aria-live) al escribir. */}
          <div className="mt-2 grid grid-cols-4 gap-1.5" aria-hidden="true">
            {[1, 2, 3, 4].map((i) => (
              <span key={i} className={`h-1 rounded-full transition-colors duration-300 ${i <= score ? level.bar : "bg-slate-200"}`} />
            ))}
          </div>
          <span id="password-strength" className="sr-only" aria-live="polite">
            {score > 0 ? t.auth.strengthLabel(label) : ""}
          </span>
        </div>

        <PasswordField
          id="confirm"
          name="confirm"
          label={
            <>
              {t.auth.confirmPassword}
              {mismatch && <span className="text-[11px] font-bold text-rose-600">{t.auth.noMatch}</span>}
            </>
          }
          icon={icons.check}
          iconClass={matches ? "text-emerald-500" : "text-faint"}
          placeholder="••••••••••••"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          aria-invalid={mismatch || undefined}
          required
        />

        <label className="flex cursor-pointer items-start gap-2 pt-1 text-[12px] leading-snug text-muted">
          <input type="checkbox" required className="mt-0.5 size-3.5 shrink-0 accent-brand" defaultChecked />
          <span>
            {t.auth.acceptTermsPrefix}{" "}
            <Link href="/terminos" target="_blank" className="font-bold text-brand hover:underline">
              {t.auth.terms}
              <span className="sr-only"> {t.common.openInNewTab}</span>
            </Link>{" "}
            {t.auth.and} {t.auth.the}{" "}
            <Link href="/privacidad" target="_blank" className="font-bold text-brand hover:underline">
              {t.auth.privacyPolicy}
              <span className="sr-only"> {t.common.openInNewTab}</span>
            </Link>{" "}
            {t.auth.acceptTermsSuffix}
          </span>
        </label>

        <Captcha resetKey={state} />
        <div className="pt-1">
          <SubmitButton pending={pending}>{t.auth.registerButton}</SubmitButton>
        </div>
      </form>

      <p className="mt-5 text-center text-[12.5px] text-muted">
        {t.auth.haveAccount}{" "}
        <Link href="/login" className="font-bold text-brand hover:underline">
          {t.auth.loginButton}
        </Link>
      </p>
    </>
  );
}
