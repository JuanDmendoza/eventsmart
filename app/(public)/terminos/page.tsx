import type { Metadata } from "next";
import InfoPage, { InfoSections, type InfoSection } from "@/components/layout/InfoPage";

export const metadata: Metadata = {
  title: "Términos de Servicio · EventSmart",
};

// Texto de ejemplo: debe ser revisado por un abogado antes de publicarse.
const sections: InfoSection[] = [
  {
    title: "Aceptación de los términos",
    body: ["Al crear una cuenta o usar EventSmart aceptas estos términos. Si no estás de acuerdo, no debes usar la plataforma."],
  },
  {
    title: "Cuenta y seguridad",
    body: [
      "Eres responsable de la información que registras y de mantener la confidencialidad de tu contraseña.",
      "Debes avisarnos de inmediato si sospechas de un uso no autorizado de tu cuenta.",
    ],
  },
  {
    title: "Compra y uso de boletos",
    body: [
      "Cada boleto tiene un código QR único y personal. Solo permite un ingreso: un segundo intento de uso será rechazado en la puerta.",
      "Compartir o publicar tu QR puede permitir que otra persona lo use antes que tú. EventSmart no se hace responsable por ese caso.",
    ],
  },
  {
    title: "Cambios, transferencias y reembolsos",
    body: ["Las condiciones de cambio y reembolso dependen de cada evento y se muestran antes de la compra. Para solicitarlos, escríbenos desde la página de contacto."],
  },
  {
    title: "Conducta en los eventos",
    body: ["El personal puede negar o retirar el acceso a quien incumpla las normas del recinto o ponga en riesgo a otros asistentes, sin derecho a reembolso."],
  },
  {
    title: "Limitación de responsabilidad",
    body: ["EventSmart gestiona la venta y el control de acceso, pero la realización del evento es responsabilidad de su organizador."],
  },
  {
    title: "Cambios a estos términos",
    body: ["Podemos actualizar estos términos. Los cambios importantes se avisarán en la plataforma o por correo."],
  },
];

export default function TerminosPage() {
  return (
    <InfoPage
      title="Términos de"
      accent="Servicio"
      intro="Las reglas para usar EventSmart, comprar boletos y acceder a los eventos."
      updated="29 de noviembre de 2026"
    >
      <InfoSections sections={sections} />
    </InfoPage>
  );
}
