import { describe, expect, it } from "vitest";
import { createEvent, createUser, day, deactivate, expectRule, holder, newDoc, reserve, service, sha256, ticketByCode, type EventInput, type TestUser } from "./helpers";

/* public.cancel_my_ticket y public.transfer_my_ticket: lo que el cliente hace con sus boletos. */

/** Cuenta con un boleto confirmado para un evento nuevo (a la venta, en una semana, salvo lo indicado). */
async function owner(event: EventInput = {}) {
  const user = await createUser();
  const ev = await createEvent(event);
  const { data: codes, error } = await reserve(user, ev.id, [holder()]);
  if (error) throw error;
  return { user, event: ev, code: codes[0] as string };
}

const setEvent = (id: string, fields: Record<string, unknown>) => service.from("events").update(fields).eq("id", id);
const setTicket = (code: string, fields: Record<string, unknown>) => service.from("tickets").update(fields).eq("code", code);

describe("cancel_my_ticket", () => {
  it("cancela un boleto propio sin usar antes del día del evento", async () => {
    const { user, code } = await owner();
    expect((await user.client.rpc("cancel_my_ticket", { p_code: code })).error).toBeNull();
    expect((await ticketByCode(code))!.status).toBe("Cancelado");
  });

  it("no cancela el boleto de otra cuenta", async () => {
    const { code } = await owner();
    const other = await createUser();
    expectRule(await other.client.rpc("cancel_my_ticket", { p_code: code }), /No encontramos ese boleto/);
    expect((await ticketByCode(code))!.status).toBe("Confirmado");
  });

  it("no cancela si el evento no lo permite", async () => {
    const { user, event, code } = await owner();
    await setEvent(event.id, { user_cancellable: false });
    expectRule(await user.client.rpc("cancel_my_ticket", { p_code: code }), /no admite cancelaciones/);
  });

  it.each([
    ["el día del evento", { starts_on: day(0) }],
    ["con el evento en curso", { status: "live" }],
  ])("no cancela %s", async (_label, fields) => {
    const { user, event, code } = await owner();
    await setEvent(event.id, fields);
    expectRule(await user.client.rpc("cancel_my_ticket", { p_code: code }), /Ya no se puede cancelar/);
  });

  it.each(["Ingresado", "Cancelado"])("no cancela un boleto %s", async (status) => {
    const { user, code } = await owner();
    await setTicket(code, { status });
    expectRule(await user.client.rpc("cancel_my_ticket", { p_code: code }), /sin usar/);
  });
});

describe("transfer_my_ticket", () => {
  const transfer = (from: TestUser, code: string, email: string, doc = newDoc(), name = "Nuevo Titular") =>
    from.client.rpc("transfer_my_ticket", { p_code: code, p_email: email, p_name: name, p_doc: doc });

  it("pasa el boleto a otra cuenta con código nuevo: el QR anterior deja de valer", async () => {
    const { user: from, code } = await owner();
    const to = await createUser();
    const before = await ticketByCode(code);
    await setTicket(code, { reminder_sent_at: new Date().toISOString() });

    const { data: newCode, error } = await transfer(from, code, to.email, "98765432", "Bea");
    expect(error).toBeNull();
    expect(newCode).not.toBe(code);
    expect(newCode).toMatch(/^TKT-[A-HJ-NP-Z2-9]{10}$/);

    expect(await ticketByCode(code)).toBeNull();
    const after = await ticketByCode(newCode);
    expect(after).toMatchObject({
      id: before!.id,
      owner_id: to.id,
      holder_name: "Bea",
      holder_doc: "98765432",
      status: "Confirmado",
      reminder_sent_at: null,
      qr_hash: sha256(newCode),
    });

    // Quien lo dio ya no lo ve; quien lo recibe sí.
    expect((await from.client.from("tickets").select("id").eq("id", before!.id)).data).toEqual([]);
    expect((await to.client.from("tickets").select("id").eq("id", before!.id)).data).toHaveLength(1);
  });

  it("encuentra la cuenta aunque el correo venga con mayúsculas o espacios", async () => {
    const { user: from, code } = await owner();
    const to = await createUser();
    expect((await transfer(from, code, `  ${to.email.toUpperCase()} `)).error).toBeNull();
  });

  it("no transfiere a la misma cuenta", async () => {
    const { user, code } = await owner();
    expectRule(await transfer(user, code, user.email), /ya es tuyo/);
  });

  it("no transfiere a un correo sin cuenta ni a una cuenta desactivada (devuelve null, sin error)", async () => {
    const { user, code } = await owner();
    expect(await transfer(user, code, "nadie-registrado@example.com")).toMatchObject({ data: null, error: null });
    const inactive = await createUser();
    await deactivate(inactive);
    expect(await transfer(user, code, inactive.email)).toMatchObject({ data: null, error: null });
    expect((await ticketByCode(code))!.owner_id).toBe(user.id);
  });

  it("no transfiere el boleto de otra cuenta", async () => {
    const { code } = await owner();
    const [thief, to] = await Promise.all([createUser(), createUser()]);
    expectRule(await transfer(thief, code, to.email), /No encontramos ese boleto/);
  });

  it("respeta el máximo por cuenta de quien recibe", async () => {
    const { user: from, event, code } = await owner({ max_per_user: 1 });
    const to = await createUser();
    expect((await reserve(to, event.id, [holder()])).error).toBeNull();
    expectRule(await transfer(from, code, to.email), /ya tiene el máximo/);
  });

  it("no deja repetir un documento que ya tiene boleto para el evento", async () => {
    const { user: from, event, code } = await owner();
    const [to, other] = await Promise.all([createUser(), createUser()]);
    expect((await reserve(other, event.id, [holder("55443322")])).error).toBeNull();
    // Igual que un correo sin cuenta: null sin error, para no revelar qué documentos tienen boleto.
    expect(await transfer(from, code, to.email, "55.443.322")).toMatchObject({ data: null, error: null });
    expect((await ticketByCode(code))!.owner_id).toBe(from.id);
  });

  it("tras 5 intentos que revelan datos de terceros en una hora, rechaza la transferencia", async () => {
    const { user: from, event, code } = await owner();
    const [to, other] = await Promise.all([createUser(), createUser()]);
    expect((await reserve(other, event.id, [holder("77665544")])).error).toBeNull();

    // Correos sin cuenta y documentos con boleto suman en el mismo límite.
    for (let i = 0; i < 3; i++) expect((await transfer(from, code, `nadie-${i}@example.com`)).data).toBeNull();
    for (let i = 0; i < 2; i++) expect((await transfer(from, code, to.email, "77665544")).data).toBeNull();

    // Ni siquiera un intento válido pasa durante la hora siguiente.
    expectRule(await transfer(from, code, to.email), /varios intentos/);
    expect((await ticketByCode(code))!.owner_id).toBe(from.id);
  });

  it("valida el nombre y el documento de quien usará el boleto", async () => {
    const { user: from, code } = await owner();
    const to = await createUser();
    expectRule(await transfer(from, code, to.email, newDoc(), " "), /nombre/);
    expectRule(await transfer(from, code, to.email, "12"), /Documento inválido/);
  });

  it.each([
    ["el día del evento", { starts_on: day(0) }],
    ["con el evento en curso", { status: "live" }],
  ])("no transfiere %s", async (_label, fields) => {
    const { user: from, event, code } = await owner();
    const to = await createUser();
    await setEvent(event.id, fields);
    expectRule(await transfer(from, code, to.email), /Ya no se puede transferir/);
  });

  it("no transfiere un boleto ya usado", async () => {
    const { user: from, code } = await owner();
    const to = await createUser();
    await setTicket(code, { status: "Ingresado" });
    expectRule(await transfer(from, code, to.email), /sin usar/);
  });

  it("quien recibe el boleto sale de la lista de espera del evento", async () => {
    const { user: from, event, code } = await owner();
    const to = await createUser();
    expect((await to.client.from("waitlist").insert({ event_id: event.id, user_id: to.id })).error).toBeNull();
    expect((await transfer(from, code, to.email)).error).toBeNull();
    const { count } = await service.from("waitlist").select("user_id", { count: "exact", head: true }).eq("event_id", event.id);
    expect(count).toBe(0);
  });
});
