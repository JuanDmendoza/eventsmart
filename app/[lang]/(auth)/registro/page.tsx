import { Suspense } from "react";
import AuthShell from "@/components/auth/AuthShell";
import { TicketDevice } from "@/components/auth/devices";
import RegisterForm from "@/components/auth/RegisterForm";
import RedirectIfSignedIn from "@/components/auth/RedirectIfSignedIn";
import { metadataFor } from "@/lib/i18n/metadata";

export const generateMetadata = metadataFor("/registro", (t) => t.meta.register);

export default function RegisterPage() {
  return (
    <AuthShell device={<TicketDevice />}>
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <RegisterForm />
    </AuthShell>
  );
}
