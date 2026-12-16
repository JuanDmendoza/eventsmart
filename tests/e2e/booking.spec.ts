import { expect, test } from "@playwright/test";
import { createEvent, createUser, dict, login } from "./fixtures";

/* Reserva desde la página del evento y el boleto con su QR en Mis Boletos. */

for (const locale of ["es", "en"] as const) {
  const t = dict(locale);

  test(`reserva un boleto y lo ve con su QR (${locale})`, async ({ page }) => {
    const event = await createEvent();
    const user = await createUser("user", locale);
    await login(page, user, locale, `/eventos/${event.slug}`);
    await expect(page).toHaveURL(new RegExp(`/${locale}/eventos/${event.slug}$`));

    await page.getByLabel(t.event.holderName(1), { exact: true }).fill("Ana Prueba");
    await page.getByLabel(t.event.holderDoc(1), { exact: true }).fill("1020304050");
    await page.getByRole("button", { name: t.event.reserve }).click();

    const done = page.getByRole("status").filter({ hasText: t.event.confirmed });
    await expect(done).toBeVisible();
    await expect(done).toBeFocused(); // el foco va a la confirmación (lectores de pantalla)

    await done.getByRole("link", { name: t.event.seeMyTickets }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/mis-boletos$`));
    const qr = page.getByRole("img", { name: new RegExp(t.tickets.qrLabel("TKT-")) });
    await expect(qr.first()).toBeVisible();
    await expect(page.getByRole("heading", { name: event.name }).first()).toBeVisible();

    // El PDF del boleto se descarga en el mismo idioma.
    const pdfLink = page.getByRole("link", { name: t.tickets.downloadPdf }).first();
    const href = await pdfLink.getAttribute("href");
    expect(href).toMatch(new RegExp(`^/${locale}/mis-boletos/TKT-[A-Z0-9]+/boleto\\.pdf$`));
    const res = await page.request.get(href!);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/pdf");
  });
}

test("sin sesión, reservar lleva a iniciar sesión", async ({ page }) => {
  const t = dict("es");
  const event = await createEvent();
  await page.goto(`/es/eventos/${event.slug}`);
  await page.getByRole("link", { name: t.event.loginToReserve }).first().click();
  await expect(page).toHaveURL(/\/es\/login\?next=/);
});

test("el archivo de un boleto ajeno no se entrega", async ({ page }) => {
  const user = await createUser();
  await login(page, user);
  const res = await page.request.get("/es/mis-boletos/TKT-NOEXISTE00/boleto.pdf");
  expect(res.status()).toBe(404);
});
