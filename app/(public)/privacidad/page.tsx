import type { Metadata } from "next";
import InfoPage, { InfoSections, type InfoSection } from "@/components/layout/InfoPage";

export const metadata: Metadata = {
  title: "Privacidad · EventSmart",
};

// Texto de ejemplo: debe ser revisado por un abogado antes de publicarse.
const sections: InfoSection[] = [
  {
    title: "Datos que recopilamos",
    body: [
      "Nombre, documento de identidad, correo electrónico y los datos de tus boletos al registrarte y comprar.",
      "Registros de acceso: cuándo y en qué puerta se validó tu boleto.",
    ],
  },
  {
    title: "Para qué los usamos",
    body: ["Emitir y validar tus boletos, prevenir fraude y duplicados, atender tus solicitudes de soporte y mejorar el servicio."],
  },
  {
    title: "Con quién los compartimos",
    body: ["Con el organizador del evento al que asistes y con proveedores que nos ayudan a operar la plataforma. No vendemos tus datos personales."],
  },
  {
    title: "Seguridad",
    body: ["Protegemos tu información con cifrado en tránsito y controles de acceso. Los códigos QR se generan de forma única para cada boleto."],
  },
  {
    title: "Tus derechos",
    body: ["Puedes pedir acceso, corrección o eliminación de tus datos escribiéndonos desde la página de contacto."],
  },
  {
    title: "Conservación",
    body: ["Guardamos tus datos mientras tengas una cuenta activa o sea necesario por obligaciones legales y de seguridad del evento."],
  },
];

export default function PrivacidadPage() {
  return (
    <InfoPage
      title="Política de"
      accent="Privacidad"
      intro="Qué datos tuyos usamos, para qué y cómo los protegemos."
      updated="29 de noviembre de 2026"
    >
      <InfoSections sections={sections} />
    </InfoPage>
  );
}
