import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { localizePath, negotiateLocale, splitLocale, switchLocalePath } from "@/lib/i18n/config";
import { translateDbMessage } from "@/lib/i18n/dbMessages";
import en from "@/lib/i18n/dictionaries/en";
import es from "@/lib/i18n/dictionaries/es";

describe("splitLocale", () => {
  it("separa el idioma del resto de la ruta", () => {
    expect(splitLocale("/en/eventos/x")).toEqual({ locale: "en", path: "/eventos/x" });
    expect(splitLocale("/es")).toEqual({ locale: "es", path: "/" });
  });

  it("sin prefijo válido no hay idioma", () => {
    expect(splitLocale("/mis-boletos")).toEqual({ locale: null, path: "/mis-boletos" });
    expect(splitLocale("/fr/eventos")).toEqual({ locale: null, path: "/fr/eventos" });
    // "/english" no es "/en"
    expect(splitLocale("/english")).toEqual({ locale: null, path: "/english" });
  });
});

describe("localizePath", () => {
  it("antepone el idioma a las rutas públicas", () => {
    expect(localizePath("en", "/mis-boletos")).toBe("/en/mis-boletos");
    expect(localizePath("es", "/")).toBe("/es");
    expect(localizePath("en", "/?q=rock")).toBe("/en?q=rock");
    expect(localizePath("en", "/login?next=%2Fperfil")).toBe("/en/login?next=%2Fperfil");
  });

  it("no toca admin, staff, API, el callback de Supabase ni las URL externas", () => {
    for (const p of ["/admin", "/admin/eventos", "/staff", "/api/cron/recordatorios", "/auth/callback?code=1"]) {
      expect(localizePath("en", p)).toBe(p);
    }
    expect(localizePath("en", "https://ejemplo.com/x")).toBe("https://ejemplo.com/x");
    expect(localizePath("en", "//ejemplo.com/x")).toBe("//ejemplo.com/x");
  });

  it("no duplica un prefijo que ya está", () => {
    expect(localizePath("en", "/es/contacto")).toBe("/es/contacto");
  });

  it("no confunde rutas que solo empiezan igual que una zona sin idioma", () => {
    expect(localizePath("en", "/administracion")).toBe("/en/administracion");
  });
});

describe("switchLocalePath", () => {
  it("lleva a la misma página en el otro idioma", () => {
    expect(switchLocalePath("/en/eventos/x", "es")).toBe("/es/eventos/x");
    expect(switchLocalePath("/es", "en")).toBe("/en");
  });
});

describe("negotiateLocale", () => {
  it("elige el idioma con mayor peso que la app tenga", () => {
    expect(negotiateLocale("en-US,en;q=0.9,es;q=0.8")).toBe("en");
    expect(negotiateLocale("fr-FR,fr;q=0.9,en;q=0.5,es;q=0.7")).toBe("es");
    expect(negotiateLocale("es-CO")).toBe("es");
  });

  it("sin coincidencias o sin cabecera, español", () => {
    expect(negotiateLocale(null)).toBe("es");
    expect(negotiateLocale("")).toBe("es");
    expect(negotiateLocale("de,fr;q=0.5")).toBe("es");
    expect(negotiateLocale("en;q=0")).toBe("es");
  });
});

/** Rutas de todas las hojas del diccionario, con el tipo de cada una ("string" o "function/2"). */
function shape(obj: unknown, prefix = ""): string[] {
  if (typeof obj === "function") return [`${prefix}:function/${obj.length}`];
  if (Array.isArray(obj)) return [`${prefix}:array/${obj.length}`, ...obj.flatMap((v, i) => shape(v, `${prefix}[${i}]`))];
  if (obj && typeof obj === "object") return Object.entries(obj).flatMap(([k, v]) => shape(v, prefix ? `${prefix}.${k}` : k));
  return [`${prefix}:${typeof obj}`];
}

describe("diccionarios", () => {
  it("inglés y español tienen las mismas claves, tipos y número de argumentos", () => {
    expect(shape(es).length).toBeGreaterThan(300);
    expect(shape(en)).toEqual(shape(es));
  });

  it("no hay textos vacíos", () => {
    // auth.strength[0]: nivel "sin contraseña", que no muestra texto a propósito.
    const ALLOWED_EMPTY = ["auth.strength[0]"];
    const empty = (d: unknown) => shape(d).filter((s) => s.endsWith(":string")).map((s) => s.split(":")[0]);
    const get = (d: unknown, path: string) =>
      path.split(/\.|\[|\]/).filter(Boolean).reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], d);
    for (const d of [es, en]) {
      for (const path of empty(d).filter((p) => !ALLOWED_EMPTY.includes(p))) expect(String(get(d, path)).trim(), path).not.toBe("");
    }
  });
});

describe("translateDbMessage", () => {
  // Mensajes P0001 de supabase/schema.sql que puede ver un cliente (reservar, cancelar, transferir,
  // contacto). Los del panel de admin y del staff siguen en español: esas zonas no se traducen.
  const ADMIN_OR_STAFF = [/^No se puede borrar a /, /^El staff solo puede/, /^Hoy no se admiten ingresos/, /^El aforo (de|no puede)/];
  const schema = readFileSync("supabase/schema.sql", "utf8");
  const messages = [...schema.matchAll(/raise exception '([^']+)'/g)]
    .map((m) => m[1])
    .filter((msg) => !ADMIN_OR_STAFF.some((re) => re.test(msg)))
    // Los % son los valores que pone la base: aquí, unos de ejemplo.
    .map((msg) => {
      let n = 0;
      return msg.replace(/%/g, () => (n++ % 2 === 0 ? "3" : "2"));
    });

  it("encuentra los mensajes en el esquema", () => {
    expect(messages.length).toBeGreaterThan(20);
  });

  it.each([...new Set(messages)])("traduce: %s", (msg) => {
    const out = translateDbMessage(msg, "en");
    expect(out).not.toBe(msg);
    expect(out).not.toMatch(/[áéíóúñ¿¡]/i);
  });

  it("en español devuelve el mensaje tal cual", () => {
    expect(translateDbMessage("El evento no existe.", "es")).toBe("El evento no existe.");
  });

  it("conserva los datos del mensaje", () => {
    expect(translateDbMessage("Puedes tener máximo 4 boleto(s) para este evento (ya tienes 2).", "en")).toContain("4");
  });

  it("un mensaje desconocido se muestra sin traducir", () => {
    expect(translateDbMessage("Algo nuevo.", "en")).toBe("Algo nuevo.");
  });
});
