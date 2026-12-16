import Link from "next/link";
import ErrorState, { primaryButton } from "@/components/layout/ErrorState";

/** 404 dentro del panel: secciones o eventos que no existen (va dentro de app/admin/layout.tsx). */
export default function AdminNotFound() {
  return (
    <ErrorState fullScreen={false} code="404" title="Página no" accent="encontrada" message="Esta sección o este evento no existe en el panel.">
      <Link href="/admin" className={primaryButton}>
        Ir al dashboard
      </Link>
    </ErrorState>
  );
}
