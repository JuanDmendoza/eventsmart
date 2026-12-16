import { expect, test } from "@playwright/test";
import { createEvent, createGate, createUser, day, dict, expectAccessible, issueTicket, login } from "./fixtures";

/*
 * Revisión automática con axe (WCAG 2.1 A y AA) de las páginas principales, en los dos idiomas.
 * axe encuentra cerca de la mitad de los problemas reales: no reemplaza probar con teclado y lector
 * de pantalla, pero evita retrocesos (contraste, etiquetas, roles, nombres de botones…).
 */

// El preloader de la portada se omite con prefers-reduced-motion (y así axe ve la página final).
test.use({ colorScheme: "light", reducedMotion: "reduce" });

const PUBLIC_PAGES = ["/", "/login", "/registro", "/recuperar", "/contacto", "/terminos", "/privacidad", "/soporte"];

for (const locale of ["es", "en"] as const) {
  for (const path of PUBLIC_PAGES) {
    test(`${locale}${path}`, async ({ page }) => {
      await page.goto(`/${locale}${path === "/" ? "" : path}`);
      await expect(page.locator("main").first()).toBeVisible();
      await expectAccessible(page);
    });
  }

  test(`${locale}/eventos/[slug] sin sesión y con sesión`, async ({ page }) => {
    const event = await createEvent();
    await page.goto(`/${locale}/eventos/${event.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectAccessible(page);

    await login(page, await createUser(), locale, `/eventos/${event.slug}`);
    await expect(page.getByRole("button", { name: dict(locale).event.reserve })).toBeVisible();
    await expectAccessible(page);
  });

  test(`${locale}/mis-boletos y ${locale}/perfil`, async ({ page }) => {
    const event = await createEvent();
    const user = await createUser("user", locale);
    await issueTicket(event.id, user.id, user.name);
    await login(page, user, locale);
    await expect(page.getByRole("img", { name: new RegExp(dict(locale).tickets.qrLabel("TKT-")) }).first()).toBeVisible();
    await expectAccessible(page);

    await page.goto(`/${locale}/perfil`);
    await expect(page.getByRole("heading", { name: dict(locale).profile.dataTitle })).toBeVisible();
    await expectAccessible(page);
  });
}

test("diálogo de transferir boleto: foco, Escape y accesibilidad", async ({ page }) => {
  const t = dict("es");
  const event = await createEvent();
  const user = await createUser();
  const code = await issueTicket(event.id, user.id, user.name);
  await login(page, user);

  const opener = page.getByRole("button", { name: t.tickets.transferFor(code) }).first();
  await opener.click();
  const dialog = page.getByRole("dialog", { name: new RegExp(t.tickets.transfer) });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel(t.tickets.transferEmail)).toBeFocused();
  await expectAccessible(page);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test("puesto de staff (escritorio)", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const event = await createEvent({ status: "live", starts_on: day(0) });
  await createGate(event.id);
  await login(page, await createUser("staff"));
  await expect(page.getByLabel("Documento o código del boleto")).toBeVisible();
  // La imagen de la cámara (sin permiso en el navegador de pruebas) no forma parte de la revisión.
  await expectAccessible(page, { exclude: ["video"] });
});
