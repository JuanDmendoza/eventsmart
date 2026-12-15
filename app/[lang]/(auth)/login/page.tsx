import { Suspense } from "react";
import AuthShell from "@/components/auth/AuthShell";
import { DashboardDevice } from "@/components/auth/devices";
import LoginForm from "@/components/auth/LoginForm";
import RedirectIfSignedIn from "@/components/auth/RedirectIfSignedIn";
import { metadataFor } from "@/lib/i18n/metadata";

export const generateMetadata = metadataFor("/login", (t) => t.meta.login);

export default function LoginPage() {
  return (
    <AuthShell device={<DashboardDevice />}>
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      {/* LoginForm lee ?next= de la URL, que solo existe en el request */}
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
