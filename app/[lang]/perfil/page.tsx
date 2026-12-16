import { Suspense } from "react";
import InfoPage from "@/components/layout/InfoPage";
import { PasswordForm, ProfileDataForm } from "@/components/profile/ProfileForms";
import MobileTabBar from "@/components/tickets/MobileTabBar";
import { requireRole } from "@/lib/auth";
import { isLocale } from "@/lib/i18n";
import { metadataFor } from "@/lib/i18n/metadata";
import { getPageDictionary } from "@/lib/i18n/page";
import { createClient } from "@/lib/supabase/server";

export const generateMetadata = metadataFor("/perfil", (t) => t.meta.profile);

async function ProfileContent({ searchParams }: { searchParams: PageProps<"/[lang]/perfil">["searchParams"] }) {
  const { locale, t } = await getPageDictionary();
  const user = await requireRole("user", "staff", "admin");
  const supabase = await createClient();
  const [{ data: profile }, { data: auth }, params] = await Promise.all([
    supabase.from("profiles").select("full_name, email, dni, locale").eq("id", user.id).single(),
    supabase.auth.getUser(),
    searchParams,
  ]);
  const providers = (auth.user?.app_metadata.providers as string[] | undefined) ?? ["email"];
  const mailLocale = profile?.locale && isLocale(profile.locale) ? profile.locale : locale;

  return (
    <div className="space-y-4">
      {params.clave === "actualizada" && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-semibold text-emerald-800">
          {t.profile.passwordUpdated}
        </p>
      )}
      <ProfileDataForm
        name={profile?.full_name ?? user.name}
        email={profile?.email ?? auth.user?.email ?? ""}
        dni={profile?.dni ?? null}
        mailLocale={mailLocale}
      />
      <PasswordForm hasPassword={providers.includes("email")} />
    </div>
  );
}

function ProfileFallback({ label }: { label: string }) {
  return (
    <div className="space-y-4" role="status" aria-busy="true" aria-label={label}>
      <div className="h-[340px] animate-pulse rounded-2xl bg-slate-200" />
      <div className="h-[300px] animate-pulse rounded-2xl bg-slate-200" />
    </div>
  );
}

export default async function PerfilPage({ searchParams }: PageProps<"/[lang]/perfil">) {
  const { t } = await getPageDictionary();
  return (
    <>
      <InfoPage title={t.profile.titleLead} accent={t.profile.titleAccent} intro={t.profile.intro}>
        <div className="pb-16 md:pb-0">
          <Suspense fallback={<ProfileFallback label={t.profile.loading} />}>
            <ProfileContent searchParams={searchParams} />
          </Suspense>
        </div>
      </InfoPage>
      <MobileTabBar active="perfil" />
    </>
  );
}
