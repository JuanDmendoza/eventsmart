import type { Metadata } from "next";
import { Suspense } from "react";
import AuthShell from "@/components/auth/AuthShell";
import { TicketDevice } from "@/components/auth/devices";
import RegisterForm from "@/components/auth/RegisterForm";
import RedirectIfSignedIn from "@/components/auth/RedirectIfSignedIn";

export const metadata: Metadata = {
  title: "Crear cuenta · EventSmart",
};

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
