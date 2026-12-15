"use client";

import NextLink from "next/link";
import { useLocalePath } from "./I18nProvider";

/**
 * next/link que antepone el idioma de la página a las rutas internas de la parte pública
 * ("/contacto" → "/en/contacto"). Las de admin/staff y las URL externas quedan igual.
 * Úsese en lugar de next/link en todo lo que cuelga de app/[lang].
 */
export default function Link({ href, ...props }: React.ComponentProps<typeof NextLink> & { href: string }) {
  const localize = useLocalePath();
  return <NextLink href={localize(href)} {...props} />;
}
