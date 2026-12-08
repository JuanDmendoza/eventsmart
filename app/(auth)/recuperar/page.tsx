import type { Metadata } from "next";
import { Suspense } from "react";
import AuthShell from "@/components/auth/AuthShell";
import { DashboardDevice } from "@/components/auth/devices";
import RecoverForm from "@/components/auth/RecoverForm";

export const metadata: Metadata = {
  title: "Recuperar contraseña · EventSmart",
};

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
