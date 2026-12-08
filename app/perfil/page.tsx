import type { Metadata } from "next";
import { Suspense } from "react";
import InfoPage from "@/components/layout/InfoPage";
import { PasswordForm, ProfileDataForm } from "@/components/profile/ProfileForms";
import MobileTabBar from "@/components/tickets/MobileTabBar";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Mi perfil · EventSmart",
};

async function ProfileContent({ searchParams }: { searchParams: PageProps<"/perfil">["searchParams"] }) {
  const user = await requireRole("user", "staff", "admin");
  const supabase = await createClient();
  const [{ data: profile }, { data: auth }, params] = await Promise.all([
    supabase.from("profiles").select("full_name, email, dni").eq("id", user.id).single(),
    supabase.auth.getUser(),
    searchParams,
  ]);
  const providers = (auth.user?.app_metadata.providers as string[] | undefined) ?? ["email"];

  return (
    <div className="space-y-4">
      {params.clave === "actualizada" && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-semibold text-emerald-700">
          Tu contraseña nueva quedó guardada.
        </p>
      )}
      <ProfileDataForm
        name={profile?.full_name ?? user.name}
        email={profile?.email ?? auth.user?.email ?? ""}
        dni={profile?.dni ?? null}
      />
      <PasswordForm hasPassword={providers.includes("email")} />
    </div>
  );
}

function ProfileFallback() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Cargando perfil">
      <div className="h-[340px] animate-pulse rounded-2xl bg-slate-200" />
      <div className="h-[300px] animate-pulse rounded-2xl bg-slate-200" />
    </div>
  );
}

export default function PerfilPage({ searchParams }: PageProps<"/perfil">) {
  return (
    <>
      <InfoPage title="Mi" accent="Perfil" intro="Tus datos personales y la seguridad de tu cuenta.">
        <div className="pb-16 md:pb-0">
          <Suspense fallback={<ProfileFallback />}>
            <ProfileContent searchParams={searchParams} />
          </Suspense>
        </div>
      </InfoPage>
      <MobileTabBar active="perfil" />
    </>
  );
}
