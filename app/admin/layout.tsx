import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import RootDocument from "@/components/layout/RootDocument";
import { requireRole } from "@/lib/auth";
import { getEventOptions, getSelectedEvent } from "@/lib/services/admin";
import { AdminSidebar, AdminSidebarFallback, AdminTopBar, AdminTopBarFallback } from "./_components/nav";

export const metadata: Metadata = {
  title: "Panel de Administración · EventSmart",
};

// La sesión se lee por request: cada pieza que la usa va detrás de su propio <Suspense>
// para que el resto del layout se pinte de inmediato.
async function SidebarWithUser() {
  const user = await requireRole("admin");
  return <AdminSidebar user={{ name: user.name, initials: user.initials }} />;
}

async function TopBarWithEvents() {
  await connection();
  const [events, selected] = await Promise.all([getEventOptions(), getSelectedEvent()]);
  return <AdminTopBar events={events.map(({ slug, name, status }) => ({ slug, name, status }))} selected={selected?.slug} />;
}

/** Layout raíz del panel (en español y sin prefijo de idioma; ver components/layout/RootDocument.tsx). */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <RootDocument lang="es">
      <div className="flex min-h-screen flex-1 bg-slate-50">
        <Suspense fallback={<AdminSidebarFallback />}>
          <SidebarWithUser />
        </Suspense>
        <div className="flex min-w-0 flex-1 flex-col">
          <Suspense fallback={<AdminTopBarFallback />}>
            <TopBarWithEvents />
          </Suspense>
          <main className="mx-auto w-full max-w-[1180px] flex-1 px-6 py-8 max-sm:px-4">{children}</main>
        </div>
      </div>
    </RootDocument>
  );
}
