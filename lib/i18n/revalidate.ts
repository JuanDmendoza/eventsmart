import "server-only";

import { revalidatePath } from "next/cache";
import { localizePath, locales } from "@/lib/i18n/config";

/** revalidatePath de una página pública en todos sus idiomas: "/mis-boletos" → "/es/mis-boletos" y "/en/mis-boletos". */
export function revalidatePublicPath(path: string) {
  for (const locale of locales) revalidatePath(localizePath(locale, path));
}
