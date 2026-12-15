import RootDocument from "@/components/layout/RootDocument";

/** Layout raíz del control de puerta (en español y sin prefijo de idioma; ver components/layout/RootDocument.tsx). */
export default function StaffLayout({ children }: LayoutProps<"/staff">) {
  return <RootDocument lang="es">{children}</RootDocument>;
}
