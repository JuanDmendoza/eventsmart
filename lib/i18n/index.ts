import { defaultLocale, type Locale } from "./config";
import en from "./dictionaries/en";
import es, { type Dictionary } from "./dictionaries/es";

export * from "./config";
export type { Dictionary };

const dictionaries: Record<Locale, Dictionary> = { es, en };

/** Textos de un idioma. Síncrono: los dos diccionarios son pequeños y sirven en servidor y cliente. */
export const getDictionary = (locale: Locale): Dictionary => dictionaries[locale] ?? dictionaries[defaultLocale];
