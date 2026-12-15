import { Suspense } from "react";
import AuthShell from "@/components/auth/AuthShell";
import { DashboardDevice } from "@/components/auth/devices";
import RecoverForm from "@/components/auth/RecoverForm";
import { metadataFor } from "@/lib/i18n/metadata";

export const generateMetadata = metadataFor("/recuperar", (t) => t.meta.recover);

export default function RecuperarPage() {
  return (
    <AuthShell device={<DashboardDevice />}>
      {/* RecoverForm lee ?error= de la URL, que solo existe en el request */}
      <Suspense>
        <RecoverForm />
      </Suspense>
    </AuthShell>
  );
}
