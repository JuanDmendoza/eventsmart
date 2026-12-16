import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { getStaffContext } from "@/lib/services/tickets";
import StaffApp, { StaffLoading } from "./_components/StaffApp";

export const metadata: Metadata = {
  title: "Control de Puerta · EventSmart Staff",
};

// Sin maximumScale: bloquear el zoom impide ampliar a quien lo necesita (WCAG 1.4.4). El zoom
// accidental por doble toque en el teclado numérico lo evita touch-action: manipulation (StaffMobile).
export const viewport: Viewport = {
  themeColor: "#ffffff",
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
