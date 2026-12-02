import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { getStaffContext } from "@/lib/services/tickets";
import StaffApp, { StaffLoading } from "./_components/StaffApp";

export const metadata: Metadata = {
  title: "Control de Puerta · EventSmart Staff",
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  // Evita zoom accidental al tocar rápido los botones del teclado numérico
  maximumScale: 1,
};

async function StaffWithContext() {
  const { operator, stations } = await getStaffContext();
  return <StaffApp operator={operator} stations={stations} />;
}

export default function StaffPage() {
  return (
    <Suspense fallback={<StaffLoading />}>
      <StaffWithContext />
    </Suspense>
  );
}
