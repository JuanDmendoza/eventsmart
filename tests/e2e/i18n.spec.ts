import { expect, test } from "@playwright/test";
import { createEvent, createUser, en, es, login } from "./fixtures";

/* Idioma: prefijo en la URL, negociación por el navegador, cookie y selector. */

test.describe("sin prefijo de idioma", () => {
  test("redirige según el idioma del navegador", async ({ browser }) => {
    const english = await browser.newContext({ locale: "en-US" });
    const page = await english.newPage();
    await page.goto("/contacto");
    await expect(page).toHaveURL(/\/en\/contacto$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await english.close();
  });

  test("un idioma que la app no tiene cae al español", async ({ browser }) => {
    const german = await browser.newContext({ locale: "de-DE" });
    const page = await german.newPage();
    await page.goto("/");
    await expect(page).toHaveURL(/\/es$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await german.close();
  });

  test("una página privada pide iniciar sesión en el idioma elegido y vuelve a ella", async ({ page }) => {
    await page.goto("/en/contacto"); // deja la cookie NEXT_LOCALE=en
    await page.goto("/mis-boletos");
    await expect(page).toHaveURL(/\/en\/login\?next=%2Fmis-boletos$/);
  });
});

test("el selector lleva a la misma página en el otro idioma y lo recuerda", async ({ page }) => {
  const event = await createEvent();
  await page.goto(`/es/eventos/${event.slug}`);
  await expect(page.getByRole("heading", { level: 1, name: event.name })).toBeVisible();

  await page.getByRole("link", { name: `${es.language.switchTo} ${es.language.names.en}` }).first().click();
  await expect(page).toHaveURL(new RegExp(`/en/eventos/${event.slug}$`));
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("button", { name: en.event.reserve })).toBeVisible();

  // Sin prefijo, la cookie manda sobre el navegador (que está en español).
  await page.goto("/soporte");
  await expect(page).toHaveURL(/\/en\/soporte$/);
});

test("los enlaces alternos (hreflang) apuntan a cada idioma", async ({ page }) => {
  await page.goto("/es/contacto");
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", /\/en\/contacto$/);
  await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute("href", /\/es\/contacto$/);
});

test("un idioma desconocido en la URL es una página no encontrada", async ({ page }) => {
  const res = await page.goto("/fr/contacto");
  expect(res?.status()).toBe(404);
});

test("admin y staff no llevan prefijo de idioma", async ({ page }) => {
  const staff = await createUser("staff");
  await login(page, staff, "en");
  await expect(page).toHaveURL(/\/staff$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
});
