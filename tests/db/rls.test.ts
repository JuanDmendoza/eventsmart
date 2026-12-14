import { beforeAll, describe, expect, it } from "vitest";
import {
  anon,
  createEvent,
  createGate,
  createUser,
  day,
  deactivate,
  expectDenied,
  expectRule,
  holder,
  issueTicket,
  newCode,
  reserve,
  service,
  sha256,
  ticketByCode,
  uid,
  type TestEvent,
  type TestUser,
} from "./helpers";

/* =========================================================
   Políticas RLS y triggers de supabase/schema.sql, probados como
   los usaría alguien que llama a la API directo con su sesión
   (la clave publicable es pública: la app no es la única puerta).
   ========================================================= */

describe("boletos: cliente", () => {
  let a: TestUser;
  let b: TestUser;
  let event: TestEvent;
  let codeA: string;
  let codeB: string;

  beforeAll(async () => {
    [a, b] = await Promise.all([createUser(), createUser()]);
    event = await createEvent();
    codeA = (await reserve(a, event.id, [holder()])).data[0];
    codeB = (await reserve(b, event.id, [holder()])).data[0];
  });

  it("cada cuenta ve solo sus boletos", async () => {
    const { data } = await a.client.from("tickets").select("code").eq("event_id", event.id);
    expect(data!.map((t) => t.code)).toEqual([codeA]);
  });

  it("un visitante no ve boletos, pero sí el evento y su aforo", async () => {
    const visitor = anon();
    expect((await visitor.from("tickets").select("code").eq("event_id", event.id)).data).toEqual([]);
    expect((await visitor.from("events").select("slug").eq("id", event.id).single()).data).toEqual({ slug: event.slug });
    const { data: stats } = await visitor.from("event_stats").select("reserved").eq("event_id", event.id).single();
    expect(Number(stats!.reserved)).toBe(2);
  });

  it("no puede emitirse boletos por la API", async () => {
    const code = newCode();
    expectDenied(
      await a.client.from("tickets").insert({
        code,
        event_id: event.id,
        owner_id: a.id,
        holder_name: "Yo",
        holder_doc: "11112222",
        zone: "Platea",
        qr_hash: sha256(code),
      }),
    );
  });

  it("no puede cambiar sus boletos por la API (estado, titular) ni borrarlos", async () => {
    const updated = await a.client.from("tickets").update({ status: "Ingresado", holder_doc: "99999999" }).eq("code", codeA).select();
    expect(updated.data ?? []).toEqual([]);
    const deleted = await a.client.from("tickets").delete().eq("code", codeA).select();
    expect(deleted.data ?? []).toEqual([]);
    expect(await ticketByCode(codeA)).toMatchObject({ status: "Confirmado" });
  });

  it("no puede tocar los boletos de otra cuenta", async () => {
    const updated = await a.client.from("tickets").update({ owner_id: a.id }).eq("code", codeB).select();
    expect(updated.data ?? []).toEqual([]);
    expect((await ticketByCode(codeB))!.owner_id).toBe(b.id);
  });

  it("una cuenta desactivada deja de ver sus boletos", async () => {
    const user = await createUser();
    const ev = await createEvent();
    expect((await reserve(user, ev.id, [holder()])).error).toBeNull();
    await deactivate(user);
    expect((await user.client.from("tickets").select("code")).data).toEqual([]);
  });
});

describe("perfiles", () => {
  it("cada quien ve solo su perfil (también el staff)", async () => {
    const [user, staff] = await Promise.all([createUser(), createUser("staff")]);
    for (const who of [user, staff]) {
      const { data } = await who.client.from("profiles").select("id");
      expect(data!.map((p) => p.id)).toEqual([who.id]);
    }
  });

  it("puede editar su nombre", async () => {
    const user = await createUser();
    const { error } = await user.client.from("profiles").update({ full_name: "Nombre Nuevo" }).eq("id", user.id);
    expect(error).toBeNull();
    expect((await service.from("profiles").select("full_name").eq("id", user.id).single()).data!.full_name).toBe("Nombre Nuevo");
  });

  it.each([
    ["darse rol de admin", { role: "admin" }],
    ["darse rol de staff", { role: "staff" }],
    ["desactivar su cuenta", { active: false }],
  ])("no puede %s", async (_label, fields) => {
    const user = await createUser();
    expectDenied(await user.client.from("profiles").update(fields).eq("id", user.id));
    expect((await service.from("profiles").select("role, active").eq("id", user.id).single()).data).toEqual({ role: "user", active: true });
  });

  it("no puede cambiar el correo de su perfil (la copia de auth.users se mantiene)", async () => {
    const user = await createUser();
    await user.client.from("profiles").update({ email: "otro@example.com" }).eq("id", user.id);
    expect((await service.from("profiles").select("email").eq("id", user.id).single()).data!.email).toBe(user.email);
  });

  it("no puede editar el perfil de otra cuenta", async () => {
    const [user, other] = await Promise.all([createUser(), createUser()]);
    const res = await user.client.from("profiles").update({ full_name: "Hackeado" }).eq("id", other.id).select();
    expect(res.data ?? []).toEqual([]);
    expect((await service.from("profiles").select("full_name").eq("id", other.id).single()).data!.full_name).not.toBe("Hackeado");
  });

  it("el admin ve todos los perfiles y puede asignar roles", async () => {
    const [admin, user] = await Promise.all([createUser("admin"), createUser()]);
    expect((await admin.client.from("profiles").select("id").eq("id", user.id)).data).toHaveLength(1);
    expect((await admin.client.from("profiles").update({ role: "staff" }).eq("id", user.id)).error).toBeNull();
    expect((await service.from("profiles").select("role").eq("id", user.id).single()).data!.role).toBe("staff");
  });

  it("no se puede borrar un perfil con boletos (se desactiva)", async () => {
    const user = await createUser();
    const ev = await createEvent();
    await reserve(user, ev.id, [holder()]);
    const res = await service.from("profiles").delete().eq("id", user.id);
    expectDenied(res);
    expect(res.error!.message).toMatch(/No se puede borrar/);
  });
});

describe("boletos: staff en puerta", () => {
  let staff: TestUser;
  let today: TestEvent;
  let future: TestEvent;

  beforeAll(async () => {
    staff = await createUser("staff");
    [today, future] = await Promise.all([createEvent({ starts_on: day(0) }), createEvent({ starts_on: day(3) })]);
  });

  it("ve los boletos de un evento que hoy admite ingresos, no los de uno futuro", async () => {
    const t1 = await issueTicket(today.id);
    const t2 = await issueTicket(future.id);
    expect((await staff.client.from("tickets").select("id").eq("id", t1.id)).data).toHaveLength(1);
    expect((await staff.client.from("tickets").select("id").eq("id", t2.id)).data).toEqual([]);
  });

  it("un evento marcado 'en curso' admite ingresos aunque sea otro día", async () => {
    const live = await createEvent({ status: "live", starts_on: day(5) });
    const t = await issueTicket(live.id);
    const res = await staff.client.from("tickets").update({ status: "Ingresado" }).eq("id", t.id).select("status");
    expect(res.data).toEqual([{ status: "Ingresado" }]);
  });

  it("puede marcar como ingresado un boleto confirmado", async () => {
    const t = await issueTicket(today.id);
    const res = await staff.client.from("tickets").update({ status: "Ingresado" }).eq("id", t.id).eq("status", "Confirmado").select("id");
    expect(res.error).toBeNull();
    expect(res.data).toHaveLength(1);
  });

  it("no puede cambiar nada más del boleto", async () => {
    const t = await issueTicket(today.id);
    const res = await staff.client.from("tickets").update({ status: "Ingresado", holder_doc: "12121212" }).eq("id", t.id);
    expectDenied(res);
    expect(res.error!.message).toMatch(/solo puede marcar como ingresado/);
    expect(await ticketByCode(t.code)).toMatchObject({ status: "Confirmado" });
  });

  it("no puede devolver un boleto ingresado a confirmado (reingreso)", async () => {
    const t = await issueTicket(today.id, { status: "Ingresado" });
    expectDenied(await staff.client.from("tickets").update({ status: "Confirmado" }).eq("id", t.id));
    expect(await ticketByCode(t.code)).toMatchObject({ status: "Ingresado" });
  });

  it("no puede reactivar un boleto cancelado", async () => {
    const t = await issueTicket(today.id, { status: "Cancelado" });
    expectDenied(await staff.client.from("tickets").update({ status: "Ingresado" }).eq("id", t.id));
  });

  it("no puede 'quemar' un boleto de un evento futuro", async () => {
    const t = await issueTicket(future.id);
    const res = await staff.client.from("tickets").update({ status: "Ingresado" }).eq("id", t.id).select();
    expect(res.data ?? []).toEqual([]);
    expect(await ticketByCode(t.code)).toMatchObject({ status: "Confirmado" });
  });

  it("un cliente no puede validar boletos aunque el evento sea hoy", async () => {
    const user = await createUser();
    const t = await issueTicket(today.id, { owner_id: user.id });
    const res = await user.client.from("tickets").update({ status: "Ingresado" }).eq("id", t.id).select();
    expect(res.data ?? []).toEqual([]);
  });
});

describe("registro de accesos", () => {
  let staff: TestUser;
  let other: TestUser;
  let event: TestEvent;
  let gate: string;
  let otherEvent: TestEvent;
  let otherGate: string;

  beforeAll(async () => {
    [staff, other] = await Promise.all([createUser("staff"), createUser("staff")]);
    [event, otherEvent] = await Promise.all([createEvent({ starts_on: day(0) }), createEvent({ starts_on: day(0) })]);
    [gate, otherGate] = await Promise.all([createGate(event.id), createGate(otherEvent.id)]);
  });

  const log = (who: TestUser, fields: Record<string, unknown>) =>
    who.client
      .from("access_logs")
      .insert({ event_id: event.id, gate_id: gate, staff_id: who.id, input: "x", method: "qr", result: "invalid", ...fields })
      .select("id, scanned_at")
      .single();

  it("el staff registra lecturas a su nombre en una puerta del evento", async () => {
    const t = await issueTicket(event.id);
    expect((await log(staff, { ticket_id: t.id, result: "valid" })).error).toBeNull();
    expect((await log(staff, {})).error).toBeNull();
  });

  it("no puede registrar a nombre de otro operador", async () => {
    expectDenied(await log(staff, { staff_id: other.id }));
  });

  it("no puede usar una puerta ni un boleto de otro evento", async () => {
    expectDenied(await log(staff, { gate_id: otherGate }));
    const foreign = await issueTicket(otherEvent.id);
    expectDenied(await log(staff, { ticket_id: foreign.id, result: "valid" }));
  });

  it("una lectura válida o repetida necesita boleto", async () => {
    expectDenied(await log(staff, { result: "valid" }));
    expectDenied(await log(staff, { result: "used" }));
  });

  it("no registra en un evento que hoy no admite ingresos", async () => {
    const future = await createEvent({ starts_on: day(2) });
    const g = await createGate(future.id);
    expectDenied(await log(staff, { event_id: future.id, gate_id: g }));
  });

  it("un cliente no registra lecturas", async () => {
    const user = await createUser();
    expectDenied(await log(user, {}));
  });

  describe("hora de la lectura", () => {
    const near = (iso: string, expectedMs: number, toleranceMs = 60_000) =>
      expect(Math.abs(new Date(iso).getTime() - expectedMs)).toBeLessThan(toleranceMs);

    it("sin hora, la pone la base", async () => {
      const { data } = await log(staff, {});
      near(data!.scanned_at, Date.now());
    });

    it("conserva la hora de una lectura sin conexión de las últimas 12 horas", async () => {
      const at = new Date(Date.now() - 2 * 3_600_000);
      const { data } = await log(staff, { scanned_at: at.toISOString() });
      expect(new Date(data!.scanned_at).getTime()).toBe(at.getTime());
    });

    it.each([
      ["del futuro", 3_600_000],
      ["de hace más de 12 horas", -13 * 3_600_000],
    ])("reemplaza por la actual una hora %s", async (_label, offset) => {
      const { data } = await log(staff, { scanned_at: new Date(Date.now() + offset).toISOString() });
      near(data!.scanned_at, Date.now());
    });
  });
});

describe("incidencias", () => {
  let staff: TestUser;
  let event: TestEvent;
  let gate: string;

  beforeAll(async () => {
    staff = await createUser("staff");
    event = await createEvent({ starts_on: day(0) });
    gate = await createGate(event.id);
  });

  const report = (who: TestUser, fields: Record<string, unknown> = {}) =>
    who.client.from("incidents").insert({ event_id: event.id, gate_id: gate, staff_id: who.id, type: "Riña", urgency: "Alta", ...fields });

  it("el staff reporta a su nombre", async () => {
    expect((await report(staff)).error).toBeNull();
  });

  it("no puede reportarla ya resuelta ni a nombre de otro", async () => {
    const other = await createUser("staff");
    expectDenied(await report(staff, { resolved: true }));
    expectDenied(await report(staff, { staff_id: other.id }));
  });

  it("no acepta más de 3 fotos ni una urgencia inventada", async () => {
    expectDenied(await report(staff, { photos: ["a", "b", "c", "d"] }));
    expectDenied(await report(staff, { urgency: "Extrema" }));
  });

  it("un cliente no reporta ni ve incidencias", async () => {
    const user = await createUser();
    expectDenied(await report(user));
    expect((await user.client.from("incidents").select("id").eq("event_id", event.id)).data).toEqual([]);
  });
});

describe("mensajes de contacto", () => {
  const message = (email: string, fields: Record<string, unknown> = {}) => ({
    name: "Visitante",
    email,
    topic: "Boletos",
    message: "Hola",
    ...fields,
  });

  it("cualquiera puede escribir, pero no marcarlo como atendido ni a nombre de otra cuenta", async () => {
    const visitor = anon();
    const user = await createUser();
    expect((await visitor.from("contact_messages").insert(message(`v-${uid()}@example.com`))).error).toBeNull();
    expectDenied(await visitor.from("contact_messages").insert(message(`v-${uid()}@example.com`, { handled: true })));
    expectDenied(await visitor.from("contact_messages").insert(message(`v-${uid()}@example.com`, { user_id: user.id })));
  });

  it("limita a 3 mensajes por correo y hora", async () => {
    const visitor = anon();
    const email = `limite-${uid()}@example.com`;
    for (let i = 0; i < 3; i++) expect((await visitor.from("contact_messages").insert(message(email))).error).toBeNull();
    expectRule(await visitor.from("contact_messages").insert(message(email)), /varios mensajes de este correo/);
  });

  it("solo el admin los lee", async () => {
    const email = `leer-${uid()}@example.com`;
    await anon().from("contact_messages").insert(message(email));
    const [user, admin] = await Promise.all([createUser(), createUser("admin")]);
    expect((await user.client.from("contact_messages").select("id").eq("email", email)).data).toEqual([]);
    expect((await admin.client.from("contact_messages").select("id").eq("email", email)).data).toHaveLength(1);
  });
});

describe("lista de espera", () => {
  it("cada quien se anota a su nombre y ve solo su lugar", async () => {
    const [a, b] = await Promise.all([createUser(), createUser()]);
    const event = await createEvent();
    expect((await a.client.from("waitlist").insert({ event_id: event.id, user_id: a.id })).error).toBeNull();
    expect((await b.client.from("waitlist").insert({ event_id: event.id, user_id: b.id })).error).toBeNull();
    expect((await a.client.from("waitlist").select("user_id").eq("event_id", event.id)).data).toEqual([{ user_id: a.id }]);
  });

  it("no puede anotar a otra cuenta ni marcarse como avisado", async () => {
    const [a, b] = await Promise.all([createUser(), createUser()]);
    const event = await createEvent();
    expectDenied(await a.client.from("waitlist").insert({ event_id: event.id, user_id: b.id }));
    expectDenied(await a.client.from("waitlist").insert({ event_id: event.id, user_id: a.id, notified_at: new Date().toISOString() }));
  });

  it("no se anota a un evento finalizado", async () => {
    const user = await createUser();
    const event = await createEvent({ status: "done", starts_on: day(-2) });
    expectDenied(await user.client.from("waitlist").insert({ event_id: event.id, user_id: user.id }));
  });

  it("puede salir de la lista", async () => {
    const user = await createUser();
    const event = await createEvent();
    await user.client.from("waitlist").insert({ event_id: event.id, user_id: user.id });
    const res = await user.client.from("waitlist").delete().eq("event_id", event.id).eq("user_id", user.id).select();
    expect(res.data).toHaveLength(1);
  });
});

describe("límite de intentos (abuse_strikes)", () => {
  it("nadie la lee ni la escribe por la API, ni siquiera el admin", async () => {
    const [user, admin] = await Promise.all([createUser(), createUser("admin")]);
    for (const c of [user.client, admin.client]) {
      const read = await c.from("abuse_strikes").select("id");
      expect(read.error !== null || read.data!.length === 0).toBe(true);
      expectDenied(await c.from("abuse_strikes").insert({ user_id: user.id, kind: "doc_taken" }));
    }
  });

  it.each([
    ["strikes_exhausted", { p_kinds: ["doc_taken"] }],
    ["add_strike", { p_kind: "doc_taken" }],
  ])("%s no se puede llamar desde la API", async (fn, args) => {
    const user = await createUser();
    expectDenied(await user.client.rpc(fn, args));
  });
});

describe("admin", () => {
  it("ve todos los boletos del evento y puede corregirlos", async () => {
    const [admin, user] = await Promise.all([createUser("admin"), createUser()]);
    const event = await createEvent();
    const code = (await reserve(user, event.id, [holder(), holder()])).data[0];
    expect((await admin.client.from("tickets").select("id").eq("event_id", event.id)).data).toHaveLength(2);
    expect((await admin.client.from("tickets").update({ holder_name: "Corregido" }).eq("code", code)).error).toBeNull();
    expect((await ticketByCode(code))!.holder_name).toBe("Corregido");
  });

  it("reactivar un boleto cancelado respeta el aforo", async () => {
    const admin = await createUser("admin");
    const event = await createEvent({ capacity: 1 });
    const cancelled = await issueTicket(event.id, { status: "Cancelado" });
    await issueTicket(event.id);
    expectRule(await admin.client.from("tickets").update({ status: "Confirmado" }).eq("id", cancelled.id), /aforo máximo/);
  });

  it("un cliente no puede crear ni editar eventos", async () => {
    const user = await createUser();
    expectDenied(await user.client.from("events").insert({ slug: `x-${uid()}`, name: "X", venue: "X", starts_on: day(1), ends_on: day(1), capacity: 10 }));
    const event = await createEvent();
    const res = await user.client.from("events").update({ capacity: 999_999 }).eq("id", event.id).select();
    expect(res.data ?? []).toEqual([]);
  });

  it.todo("el admin no puede emitir dos boletos vigentes con el mismo documento (falta el índice único en la base)");
});
