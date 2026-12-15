import { connection } from "next/server";
import { Suspense } from "react";
import AuthShell from "@/components/auth/AuthShell";
import { AuthTitle } from "@/components/auth/AuthTitle";
import Link from "@/components/i18n/Link";
import { DashboardDevice } from "@/components/auth/devices";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";
import { getPageDictionary } from "@/lib/i18n/page";
import { metadataFor } from "@/lib/i18n/metadata";
import { createClient } from "@/lib/supabase/server";

export const generateMetadata = metadataFor("/restablecer", (t) => t.meta.reset);

/** Se llega desde el enlace del correo de recuperación (/auth/callback ya abrió la sesión). */
async function ResetContent() {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = typeof data?.claims?.email === "string" ? data.claims.email : null;
  const { t } = await getPageDictionary();

  if (!email) {
    return (
      <>
        <AuthTitle lead={t.auth.expiredLead} subtitle={t.auth.expiredSubtitle} />
        <Link
          href="/recuperar"
          className="flex w-full items-center justify-center rounded-lg bg-brand py-3 text-[13.5px] font-bold text-white hover:bg-brand-dark"
        >
          {t.auth.requestNewLink}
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
