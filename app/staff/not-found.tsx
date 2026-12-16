import Link from "next/link";
import ErrorState, { primaryButton } from "@/components/layout/ErrorState";

/** 404 del control de puerta. */
export default function StaffNotFound() {
  return (
    <ErrorState code="404" title="Página no" accent="encontrada" message="Esta dirección no existe en el control de puerta.">
      <Link href="/staff" className={primaryButton}>
        Volver al control de puerta
      </Link>
    </ErrorState>
  );
}
