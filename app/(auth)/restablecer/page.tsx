import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import AuthShell, { AuthTitle } from "@/components/auth/AuthShell";
import { DashboardDevice } from "@/components/auth/devices";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Nueva contraseña · EventSmart",
};

/** Se llega desde el enlace del correo de recuperación (/auth/callback ya abrió la sesión). */
async function ResetContent() {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = typeof data?.claims?.email === "string" ? data.claims.email : null;

  if (!email) {
    return (
      <>
        <AuthTitle lead="Enlace vencido en" subtitle="Este enlace ya no es válido. Pide uno nuevo para crear tu contraseña." />
        <Link
          href="/recuperar"
          className="flex w-full items-center justify-center rounded-lg bg-brand py-3 text-[13.5px] font-bold text-white hover:bg-brand-dark"
        >
          Pedir un enlace nuevo
        </Link>
      </>
    );
  }
  return <ResetPasswordForm email={email} />;
}

export default function RestablecerPage() {
  return (
    <AuthShell device={<DashboardDevice />}>
      <Suspense>
        <ResetContent />
      </Suspense>
    </AuthShell>
  );
}
