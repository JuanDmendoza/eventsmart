import { expect, test } from "@playwright/test";
import { createUser, dict, login, uid } from "./fixtures";

/* Registro, inicio y cierre de sesión, en los dos idiomas. */

for (const locale of ["es", "en"] as const) {
  const t = dict(locale);

  test(`registro de una cuenta nueva (${locale})`, async ({ page }) => {
    const email = `e2e-registro-${uid()}${uid()}@example.com`;
    await page.goto(`/${locale}/registro`);
    await page.getByLabel(t.common.fullName, { exact: true }).fill("Ana Prueba");
    await page.getByLabel(t.common.emailLabel, { exact: true }).fill(email);
    await page.getByLabel(t.auth.password, { exact: true }).fill("Una-clave-segura-123");
    await page.getByLabel(t.auth.confirmPassword, { exact: true }).fill("Una-clave-segura-123");
    await page.getByRole("button", { name: t.auth.registerButton.replace(/\s*→$/, "") }).click();

    // Supabase local no pide confirmar el correo: entra directo a Mis Boletos.
    await expect(page).toHaveURL(new RegExp(`/${locale}/mis-boletos$`));
    await expect(page.getByRole("heading", { name: t.tickets.noActiveTitle })).toBeVisible();
  });
}

test("inicio de sesión con contraseña incorrecta muestra el error", async ({ page }) => {
  const t = dict("es");
  const user = await createUser();
  await page.goto("/es/login");
  await page.getByLabel(t.common.emailLabel, { exact: true }).fill(user.email);
  await page.getByLabel(t.auth.password, { exact: true }).fill("no-es-la-clave");
  await page.getByRole("button", { name: t.auth.loginButton }).click();
  // Hay otra región role="alert": el anunciador de rutas de Next. Se busca la del formulario por su texto.
  await expect(page.getByRole("alert").filter({ hasText: t.auth.wrongCredentials })).toBeVisible();
});

test("inicio y cierre de sesión", async ({ page }) => {
  const t = dict("en");
  const user = await createUser();
  await login(page, user, "en");
  await expect(page).toHaveURL(/\/en\/mis-boletos$/);

  await page.getByRole("button", { name: t.nav.logout }).first().click();
  await expect(page).toHaveURL(/\/en\/login$/);
});
