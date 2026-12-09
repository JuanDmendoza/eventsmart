"use client";

import { useActionState } from "react";
import { changePassword, updateProfile } from "@/app/perfil/actions";
import Captcha from "@/components/ui/Captcha";
import { FormMessage, PasswordField } from "@/components/auth/fields";

const inputCls =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[13px] text-ink outline-none transition-colors placeholder:text-faint focus:border-brand focus:ring-3 focus:ring-brand/12";

const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6";

function Save({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="cursor-pointer rounded-lg bg-brand px-5 py-2.5 text-[12.5px] font-bold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70"
    >
      {pending ? "Guardando…" : children}
    </button>
  );
}

export function ProfileDataForm({ name, email, dni }: { name: string; email: string; dni: string | null }) {
  const [state, action, pending] = useActionState(updateProfile, undefined);
  return (
    <form action={action} className={card}>
      <h2 className="text-[15px] font-extrabold text-ink">Datos personales</h2>
      <p className="mb-4 text-[12px] text-muted">Tu documento se usa para prellenar tus reservas y para validarte en la puerta.</p>
      <div className="space-y-3.5">
        <FormMessage state={state} />
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-bold text-ink">Nombre completo</span>
          <input name="name" required maxLength={120} defaultValue={name} autoComplete="name" className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-bold text-ink">Documento (cédula)</span>
          <input name="dni" maxLength={20} defaultValue={dni ?? ""} placeholder="1020304050" className={`${inputCls} font-mono`} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-bold text-ink">Correo</span>
          <input value={email} disabled className={`${inputCls} cursor-not-allowed bg-slate-50 text-muted`} />
          <span className="mt-1 block text-[11px] text-faint">Para cambiar el correo de tu cuenta, escríbenos desde Contacto.</span>
        </label>
      </div>
      <div className="mt-5 flex justify-end">
        <Save pending={pending}>Guardar datos</Save>
      </div>
    </form>
  );
}

export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [state, action, pending] = useActionState(changePassword, undefined);
  return (
    // key: tras un cambio correcto, el formulario se vacía.
    <form key={state?.info} action={action} className={card}>
      <h2 className="text-[15px] font-extrabold text-ink">{hasPassword ? "Cambiar contraseña" : "Crear contraseña"}</h2>
      <p className="mb-4 text-[12px] text-muted">
        {hasPassword ? "Por seguridad te pedimos la contraseña actual." : "Entraste con Google: crea una contraseña para entrar también con tu correo."}
      </p>
      <div className="space-y-3.5">
        <FormMessage state={state} />
        {hasPassword && <PasswordField id="current" name="current" label="Contraseña actual" placeholder="••••••••" autoComplete="current-password" required />}
        <PasswordField id="password" name="password" label="Contraseña nueva" placeholder="Mínimo 8 caracteres" autoComplete="new-password" minLength={8} required />
        <PasswordField id="confirm" name="confirm" label="Repite la contraseña nueva" placeholder="••••••••" autoComplete="new-password" required />
        {/* Solo hace falta al verificar la contraseña actual (inicio de sesión ante Supabase). */}
        {hasPassword && <Captcha resetKey={state} />}
      </div>
      <div className="mt-5 flex justify-end">
        <Save pending={pending}>{hasPassword ? "Cambiar contraseña" : "Crear contraseña"}</Save>
      </div>
    </form>
  );
}
