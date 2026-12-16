"use client";

import { useActionState } from "react";
import { changePassword, updateProfile } from "@/app/[lang]/perfil/actions";
import { FormMessage, PasswordField } from "@/components/auth/fields";
import { useT } from "@/components/i18n/I18nProvider";
import Captcha from "@/components/ui/Captcha";
import { locales, type Locale } from "@/lib/i18n";

const inputCls =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[13px] text-ink outline-none transition-colors placeholder:text-muted focus:border-brand focus:ring-3 focus:ring-brand/12";

const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6";

function Save({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  const t = useT();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="cursor-pointer rounded-lg bg-brand px-5 py-2.5 text-[12.5px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
    >
      {pending ? t.common.saving : children}
    </button>
  );
}

export function ProfileDataForm({
  name,
  email,
  dni,
  mailLocale,
}: {
  name: string;
  email: string;
  dni: string | null;
  mailLocale: Locale;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(updateProfile, undefined);
  return (
    <form action={action} aria-labelledby="perfil-datos" className={card}>
      <h2 id="perfil-datos" className="text-[15px] font-extrabold text-ink">
        {t.profile.dataTitle}
      </h2>
      <p className="mb-4 text-[12px] text-muted">{t.profile.dataIntro}</p>
      <div className="space-y-3.5">
        <FormMessage state={state} />
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-bold text-ink">{t.common.fullName}</span>
          <input name="name" required maxLength={120} defaultValue={name} autoComplete="name" className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-bold text-ink">{t.common.documentId}</span>
          <input
            name="dni"
            maxLength={20}
            defaultValue={dni ?? ""}
            placeholder="1020304050"
            aria-describedby="perfil-dni-hint"
            className={`${inputCls} font-mono`}
          />
          <span id="perfil-dni-hint" className="mt-1 block text-[11px] text-muted">
            {t.common.docHint}
          </span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-bold text-ink">{t.profile.language}</span>
          <select name="locale" defaultValue={mailLocale} aria-describedby="perfil-idioma-nota" className={`${inputCls} cursor-pointer`}>
            {locales.map((l) => (
              <option key={l} value={l} lang={l}>
                {t.language.names[l]}
              </option>
            ))}
          </select>
          <span id="perfil-idioma-nota" className="mt-1 block text-[11px] text-muted">
            {t.profile.languageNote}
          </span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-bold text-ink">{t.profile.email}</span>
          <input
            value={email}
            readOnly
            aria-readonly="true"
            aria-describedby="perfil-correo-nota"
            className={`${inputCls} cursor-not-allowed bg-slate-50 text-muted`}
          />
          <span id="perfil-correo-nota" className="mt-1 block text-[11px] text-muted">
            {t.profile.emailNote}
          </span>
        </label>
      </div>
      <div className="mt-5 flex justify-end">
        <Save pending={pending}>{t.profile.saveData}</Save>
      </div>
    </form>
  );
}

export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const t = useT();
  const [state, action, pending] = useActionState(changePassword, undefined);
  const title = hasPassword ? t.profile.changePassword : t.profile.createPassword;
  return (
    // key: tras un cambio correcto, el formulario se vacía.
    <form key={state?.info} action={action} aria-labelledby="perfil-clave" className={card}>
      <h2 id="perfil-clave" className="text-[15px] font-extrabold text-ink">
        {title}
      </h2>
      <p className="mb-4 text-[12px] text-muted">{hasPassword ? t.profile.changeIntro : t.profile.createIntro}</p>
      <div className="space-y-3.5">
        <FormMessage state={state} />
        {hasPassword && (
          <PasswordField id="current" name="current" label={t.profile.currentPassword} placeholder="••••••••" autoComplete="current-password" required />
        )}
        <PasswordField
          id="password"
          name="password"
          label={t.auth.newPassword}
          placeholder={t.auth.minChars}
          autoComplete="new-password"
          minLength={8}
          required
        />
        <PasswordField id="confirm" name="confirm" label={t.profile.repeatNew} placeholder="••••••••" autoComplete="new-password" required />
        {/* Solo hace falta al verificar la contraseña actual (inicio de sesión ante Supabase). */}
        {hasPassword && <Captcha resetKey={state} />}
      </div>
      <div className="mt-5 flex justify-end">
        <Save pending={pending}>{title}</Save>
      </div>
    </form>
  );
}
