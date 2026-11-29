import type { Metadata } from "next";
import AuthShell from "@/components/auth/AuthShell";
import { TicketDevice } from "@/components/auth/devices";
import RegisterForm from "@/components/auth/RegisterForm";

export const metadata: Metadata = {
  title: "Crear cuenta · EventSmart",
};

export default function RegisterPage() {
  return (
    <AuthShell device={<TicketDevice />}>
      <RegisterForm />
    </AuthShell>
  );
}
