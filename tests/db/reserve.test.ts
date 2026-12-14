import { describe, expect, it } from "vitest";
import {
  anon,
  createEvent,
  createUser,
  day,
  deactivate,
  expectDenied,
  expectRule,
  holder,
  newDoc,
  reserve,
  service,
  sha256,
} from "./helpers";

/* public.reserve_tickets: todas las reglas de la venta al público, en una sola transacción. */

describe("reserve_tickets", () => {
  it("emite boletos a nombre de quien reserva, con el precio y la zona del pase", async () => {
    const user = await createUser();
    const event = await createEvent({ passes: [{ pass: "VIP", price: 120_000, zone: "Palco" }] });

    const { data: codes, error } = await reserve(user, event.id, [holder(), holder()], "VIP");
    expect(error).toBeNull();
    expect(codes).toHaveLength(2);

    const { data: rows } = await service.from("tickets").select("code, owner_id, pass, zone, price, status, qr_hash").in("code", codes);
    expect(rows).toHaveLength(2);
    for (const row of rows!) {
      expect(row.code).toMatch(/^TKT-[A-HJ-NP-Z2-9]{10}$/);
      expect(row).toMatchObject({ owner_id: user.id, pass: "VIP", zone: "Palco", price: 120_000, status: "Confirmado" });
      expect(row.qr_hash).toBe(sha256(row.code));
    }
  });

  it("guarda el documento en mayúsculas y sin espacios", async () => {
    const user = await createUser();
    const event = await createEvent();
    const { data: codes } = await reserve(user, event.id, [{ name: "  Ana  ", doc: " ab-12345 ", adult: false }]);
    const { data } = await service.from("tickets").select("holder_name, holder_doc, adult").eq("code", codes[0]).single();
    expect(data).toEqual({ holder_name: "Ana", holder_doc: "AB-12345", adult: false });
  });

  it("sin sesión no se puede reservar", async () => {
    const event = await createEvent();
    const result = await anon().rpc("reserve_tickets", { p_event_id: event.id, p_pass: "General", p_holders: [holder()] });
    expectDenied(result);
  });

  it("una cuenta desactivada no puede reservar", async () => {
    const user = await createUser();
    await deactivate(user);
    const event = await createEvent();
    expectRule(await reserve(user, event.id, [holder()]), /Inicia sesión/);
  });

  describe("venta abierta", () => {
    it.each([
      ["próximamente", { status: "upcoming" as const }],
      ["finalizado", { status: "done" as const }],
      ["ya terminó aunque siga 'a la venta'", { starts_on: day(-3), ends_on: day(-1) }],
    ])("no vende boletos de un evento %s", async (_label, fields) => {
      const user = await createUser();
      const event = await createEvent(fields);
      expectRule(await reserve(user, event.id, [holder()]), /no tiene boletos a la venta/);
    });

    it("vende el día del evento y mientras está en curso", async () => {
      const user = await createUser();
      const today = await createEvent({ starts_on: day(0) });
      const live = await createEvent({ status: "live", starts_on: day(-1), ends_on: day(1) });
      expect((await reserve(user, today.id, [holder()])).error).toBeNull();
      expect((await reserve(user, live.id, [holder()])).error).toBeNull();
    });

    it("no vende mientras la validación está pausada", async () => {
      const user = await createUser();
      const event = await createEvent({ validation_paused: true });
      expectRule(await reserve(user, event.id, [holder()]), /pausada/);
    });

    it("no vende un pase que el evento no tiene", async () => {
      const user = await createUser();
      const event = await createEvent();
      expectRule(await reserve(user, event.id, [holder()], "VIP"), /no está a la venta/);
    });

    it("no acepta una lista vacía de titulares", async () => {
      const user = await createUser();
      const event = await createEvent();
      expectRule(await reserve(user, event.id, []), /al menos un boleto/);
    });
  });

  describe("titulares", () => {
    it.each([
      ["sin nombre", { name: "  ", doc: "12345678", adult: true }, /nombre/],
      ["con documento corto", { name: "Ana", doc: "1234", adult: true }, /Documento inválido/],
      ["con documento con símbolos", { name: "Ana", doc: "1234$5678", adult: true }, /Documento inválido/],
    ])("rechaza un titular %s", async (_label, h, message) => {
      const user = await createUser();
      const event = await createEvent();
      expectRule(await reserve(user, event.id, [h]), message);
    });

    it("si un titular es inválido no se emite ninguno (todo o nada)", async () => {
      const user = await createUser();
      const event = await createEvent();
      expectRule(await reserve(user, event.id, [holder(), { name: "Ana", doc: "x", adult: true }]), /Documento inválido/);
      const { count } = await service.from("tickets").select("id", { count: "exact", head: true }).eq("event_id", event.id);
      expect(count).toBe(0);
    });

    it("un documento solo puede tener un boleto vigente por evento, aunque cambie el formato", async () => {
      const [a, b] = await Promise.all([createUser(), createUser()]);
      const event = await createEvent();
      expect((await reserve(a, event.id, [holder("1020304050")])).error).toBeNull();
      // Arreglo vacío y sin error (ver abuse_strikes): el intento queda contado.
      expect(await reserve(b, event.id, [holder("1.020.304.050")])).toMatchObject({ data: [], error: null });
      expect(await reserve(b, event.id, [holder("1020304-050")])).toMatchObject({ data: [], error: null });
    });

    it("si un documento ya tiene boleto no se emite ninguno de la reserva (todo o nada)", async () => {
      const [a, b] = await Promise.all([createUser(), createUser()]);
      const event = await createEvent();
      const taken = newDoc();
      expect((await reserve(a, event.id, [holder(taken)])).error).toBeNull();
      expect((await reserve(b, event.id, [holder(), holder(taken)])).data).toEqual([]);
      const { count } = await service.from("tickets").select("id", { count: "exact", head: true }).eq("event_id", event.id);
      expect(count).toBe(1);
    });

    it("tras 5 documentos con boleto en una hora, rechaza las reservas de esa cuenta", async () => {
      const [a, b] = await Promise.all([createUser(), createUser()]);
      const event = await createEvent({ max_per_user: 10 });
      const docs = Array.from({ length: 5 }, () => newDoc());
      expect((await reserve(a, event.id, docs.map((d) => holder(d)))).error).toBeNull();

      for (const doc of docs) expect((await reserve(b, event.id, [holder(doc)])).data).toEqual([]);
      expectRule(await reserve(b, event.id, [holder()]), /varios intentos/);
      // Otra cuenta no se ve afectada.
      const c = await createUser();
      expect((await reserve(c, event.id, [holder()])).error).toBeNull();
    });

    it("tampoco se repite el documento dentro de la misma reserva", async () => {
      const user = await createUser();
      const event = await createEvent();
      const doc = newDoc();
      expectRule(await reserve(user, event.id, [holder(doc), holder(doc)]), /repetido en esta reserva/);
    });

    it("el documento de un boleto cancelado se puede volver a usar", async () => {
      const [a, b] = await Promise.all([createUser(), createUser()]);
      const event = await createEvent();
      const doc = newDoc();
      const { data: codes } = await reserve(a, event.id, [holder(doc)]);
      await service.from("tickets").update({ status: "Cancelado" }).eq("code", codes[0]);
      expect((await reserve(b, event.id, [holder(doc)])).error).toBeNull();
    });

    it("el mismo documento puede tener boleto en otro evento", async () => {
      const user = await createUser();
      const [e1, e2] = await Promise.all([createEvent(), createEvent()]);
      const doc = newDoc();
      expect((await reserve(user, e1.id, [holder(doc)])).error).toBeNull();
      expect((await reserve(user, e2.id, [holder(doc)])).error).toBeNull();
    });
  });

  describe("límites", () => {
    it("respeta el máximo por cuenta, contando los boletos que ya tiene", async () => {
      const user = await createUser();
      const event = await createEvent({ max_per_user: 2 });
      expect((await reserve(user, event.id, [holder()])).error).toBeNull();
      expectRule(await reserve(user, event.id, [holder(), holder()]), /máximo 2 boleto\(s\).*ya tienes 1/);
      expect((await reserve(user, event.id, [holder()])).error).toBeNull();
    });

    it("los boletos cancelados no cuentan para el máximo por cuenta", async () => {
      const user = await createUser();
      const event = await createEvent({ max_per_user: 1 });
      const { data: codes } = await reserve(user, event.id, [holder()]);
      await service.from("tickets").update({ status: "Cancelado" }).eq("code", codes[0]);
      expect((await reserve(user, event.id, [holder()])).error).toBeNull();
    });

    it("respeta el aforo del evento", async () => {
      const [a, b] = await Promise.all([createUser(), createUser()]);
      const event = await createEvent({ capacity: 2 });
      expect((await reserve(a, event.id, [holder(), holder()])).error).toBeNull();
      expectRule(await reserve(b, event.id, [holder()]), /aforo máximo/);
    });

    it("respeta el aforo propio de un pase sin afectar a los demás", async () => {
      const [a, b] = await Promise.all([createUser(), createUser()]);
      const event = await createEvent({
        passes: [
          { pass: "General", price: 0, zone: "Platea" },
          { pass: "VIP", price: 100_000, zone: "Palco", capacity: 1 },
        ],
      });
      expect((await reserve(a, event.id, [holder()], "VIP")).error).toBeNull();
      expectRule(await reserve(b, event.id, [holder()], "VIP"), /Se agotaron los boletos VIP/);
      expect((await reserve(b, event.id, [holder()], "General")).error).toBeNull();
    });

    it("con reservas simultáneas nunca se pasa del aforo", async () => {
      const users = await Promise.all(Array.from({ length: 6 }, () => createUser()));
      const event = await createEvent({ capacity: 3 });

      const results = await Promise.all(users.map((u) => reserve(u, event.id, [holder()])));
      const ok = results.filter((r) => r.error === null);
      expect(ok).toHaveLength(3);
      for (const r of results.filter((r) => r.error !== null)) expectRule(r, /aforo máximo/);

      const { data: stats } = await service.from("event_stats").select("reserved").eq("event_id", event.id).single();
      expect(Number(stats!.reserved)).toBe(3);
    });
  });

  it("al conseguir boleto sale de la lista de espera del evento", async () => {
    const user = await createUser();
    const event = await createEvent();
    expect((await user.client.from("waitlist").insert({ event_id: event.id, user_id: user.id })).error).toBeNull();
    expect((await reserve(user, event.id, [holder()])).error).toBeNull();
    const { count } = await service.from("waitlist").select("user_id", { count: "exact", head: true }).eq("event_id", event.id);
    expect(count).toBe(0);
  });
});
