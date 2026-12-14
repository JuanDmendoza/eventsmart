import { describe, expect, it } from "vitest";
import { createEvent, createUser, expectRule, issueTicket, service } from "./helpers";

/* =========================================================
   El aforo (del evento y de cada pase) no puede quedar por debajo
   de los boletos vigentes: guard_event_capacity y guard_pass_capacity.
   ========================================================= */

describe("aforo del evento", () => {
  it("no se puede bajar por debajo de los boletos vigentes", async () => {
    const admin = await createUser("admin");
    const event = await createEvent({ capacity: 10 });
    await Promise.all([issueTicket(event.id), issueTicket(event.id), issueTicket(event.id)]);

    expectRule(await admin.client.from("events").update({ capacity: 2 }).eq("id", event.id), /no puede ser menor.*\(3\)/);
    const { data } = await service.from("events").select("capacity").eq("id", event.id).single();
    expect(data!.capacity).toBe(10);
  });

  it("sí se puede bajar hasta los boletos vigentes, y los cancelados no cuentan", async () => {
    const admin = await createUser("admin");
    const event = await createEvent({ capacity: 10 });
    await Promise.all([issueTicket(event.id), issueTicket(event.id), issueTicket(event.id, { status: "Cancelado" })]);

    const { error } = await admin.client.from("events").update({ capacity: 2 }).eq("id", event.id);
    expect(error).toBeNull();
  });

  it("subirlo o cambiar otros campos no se ve afectado", async () => {
    const admin = await createUser("admin");
    const event = await createEvent({ capacity: 2 });
    await Promise.all([issueTicket(event.id), issueTicket(event.id)]);

    expect((await admin.client.from("events").update({ capacity: 50 }).eq("id", event.id)).error).toBeNull();
    expect((await admin.client.from("events").update({ name: "Nuevo nombre" }).eq("id", event.id)).error).toBeNull();
  });
});

describe("aforo de un pase", () => {
  it("no se puede bajar por debajo de sus boletos vigentes", async () => {
    const admin = await createUser("admin");
    const event = await createEvent({ passes: [{ pass: "VIP", price: 0, zone: "Palco", capacity: 5 }] });
    await Promise.all([issueTicket(event.id, { pass: "VIP" }), issueTicket(event.id, { pass: "VIP" })]);

    expectRule(
      await admin.client.from("event_passes").update({ capacity: 1 }).eq("event_id", event.id).eq("pass", "VIP"),
      /VIP no puede ser menor.*\(2\)/,
    );
    expect((await admin.client.from("event_passes").update({ capacity: 2 }).eq("event_id", event.id).eq("pass", "VIP")).error).toBeNull();
  });

  it("vuelve a crear un pase con boletos emitidos solo si su aforo los cubre (upsert del formulario)", async () => {
    const admin = await createUser("admin");
    const event = await createEvent({ passes: [] });
    await Promise.all([issueTicket(event.id, { pass: "Palco" }), issueTicket(event.id, { pass: "Palco" })]);

    const row = { event_id: event.id, pass: "Palco", price: 0, zone: "Palco", position: 0 };
    expectRule(await admin.client.from("event_passes").upsert({ ...row, capacity: 1 }, { onConflict: "event_id,pass" }), /no puede ser menor/);
    expect((await admin.client.from("event_passes").upsert({ ...row, capacity: null }, { onConflict: "event_id,pass" })).error).toBeNull();
  });
});
