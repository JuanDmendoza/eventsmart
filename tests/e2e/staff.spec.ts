import { expect, test } from "@playwright/test";
import { createEvent, createGate, createUser, day, issueTicket, login } from "./fixtures";

/*
 * Validación en puerta desde el puesto de escritorio (ingreso manual por código: es lo que
 * "teclea" un lector USB de QR). La cámara no se prueba aquí: el decodificador se cubre en
 * tests/unit/ticketQr.test.ts y la regla de un solo ingreso en tests/db.
 */

test.use({ viewport: { width: 1366, height: 900 } });

test("valida un boleto y rechaza el segundo ingreso", async ({ page }) => {
  const event = await createEvent({ status: "live", starts_on: day(0) });
  const gateId = await createGate(event.id);
  const owner = await createUser();
  const code = await issueTicket(event.id, owner.id, "Ana Prueba");
  const staff = await createUser("staff");

  await login(page, staff);
  await expect(page).toHaveURL(/\/staff$/);
  await page.getByLabel("Puerta de control").selectOption(gateId);

  const input = page.getByLabel("Documento o código del boleto");
  const announcer = page.locator('[role="alert"].sr-only');

  await input.fill(code);
  await input.press("Enter");
  await expect(page.getByRole("heading", { name: "ACCESO VÁLIDO" })).toBeVisible();
  await expect(page.getByText("Ana Prueba").first()).toBeVisible();
  // El resultado también se anuncia a lectores de pantalla.
  await expect(announcer).toContainText("Permitido");

  await input.fill(code);
  await input.press("Enter");
  await expect(page.getByRole("heading", { name: "YA UTILIZADO" })).toBeVisible();
  await expect(announcer).toContainText("Ya Utilizado");
});

test("un código que no existe se deniega", async ({ page }) => {
  const event = await createEvent({ status: "live", starts_on: day(0) });
  const gateId = await createGate(event.id);
  const staff = await createUser("staff");

  await login(page, staff);
  await page.getByLabel("Puerta de control").selectOption(gateId);
  const input = page.getByLabel("Documento o código del boleto");
  await input.fill("TKT-NOEXISTE00");
  await input.press("Enter");
  await expect(page.getByRole("heading", { name: "DENEGADO" })).toBeVisible();
});

test("un cliente no puede abrir el puesto de staff", async ({ page }) => {
  const user = await createUser();
  await login(page, user);
  await page.goto("/staff");
  await expect(page).not.toHaveURL(/\/staff$/);
});
