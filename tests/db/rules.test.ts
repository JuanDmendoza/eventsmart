import { describe, expect, it } from "vitest";
import { entryClosedReason } from "@/lib/services/ticketRules";
import { createEvent, createUser, day, expectDenied, service, sql } from "./helpers";

/* =========================================================
   Reglas que existen dos veces (TypeScript para la interfaz y
   SQL para hacerlas cumplir): aquí se comprueba que coinciden.
   ========================================================= */

const STATUSES = ["live", "selling", "upcoming", "done"] as const;
const RANGES: [number, number][] = [
  [-5, -1], // ya terminó
  [-2, 0], // termina hoy
  [-1, 1], // en sus días
  [0, 0], // solo hoy
  [0, 2], // empieza hoy
  [1, 3], // empieza mañana
];

// Horarios: sin hora; cierre el mismo día; y pasada la medianoche. Este último termina a las 23:59 del día
// siguiente al último, así que "terminó ayer" sigue abierto hoy (salvo en el último minuto del día).
const SCHEDULES: { start_time: string | null; end_time: string | null }[] = [
  { start_time: null, end_time: null },
  { start_time: "18:00", end_time: "23:00" },
  { start_time: "23:59:30", end_time: "23:59" },
];

describe("entryClosedReason (TS) ≡ public.event_accepts_entries (SQL)", () => {
  it("coinciden para cada estado, rango de fechas y horario", async () => {
    const cases = STATUSES.flatMap((status) =>
      RANGES.flatMap(([from, to]) => SCHEDULES.map((s) => ({ status, starts_on: day(from), ends_on: day(to), ...s }))),
    );
    const events = await Promise.all(cases.map((c) => createEvent(c)));

    const rows = await sql<{ id: string; accepts: boolean }>(
      "select id, public.event_accepts_entries(id) as accepts from public.events where id = any($1::uuid[])",
      [events.map((e) => e.id)],
    );
    const accepts = new Map(rows.map((r) => [r.id, r.accepts]));

    const mismatches = cases.filter((c, i) => (entryClosedReason(c) === null) !== accepts.get(events[i].id));
    expect(mismatches).toEqual([]);
  });

  it("un evento que no existe no admite ingresos", async () => {
    const [row] = await sql<{ accepts: boolean }>("select public.event_accepts_entries(gen_random_uuid()) as accepts");
    expect(row.accepts).toBe(false);
  });
});

describe("finalize_past_events", () => {
  it("pasa a 'done' los eventos que ya terminaron, no los de hoy ni los que siguen pasada la medianoche", async () => {
    const [past, endsToday, liveOld, overnight] = await Promise.all([
      createEvent({ starts_on: day(-3), ends_on: day(-1) }),
      createEvent({ starts_on: day(-1), ends_on: day(0) }),
      createEvent({ status: "live", starts_on: day(-2), ends_on: day(-1) }),
      // Último día ayer, pero termina hoy a las 23:59.
      createEvent({ starts_on: day(-1), ends_on: day(-1), start_time: "23:59:30", end_time: "23:59" }),
    ]);
    await sql("select public.finalize_past_events()");
    const { data } = await service.from("events").select("id, status").in("id", [past.id, endsToday.id, liveOld.id, overnight.id]);
    const status = new Map(data!.map((e) => [e.id, e.status]));
    expect(status.get(past.id)).toBe("done");
    expect(status.get(liveOld.id)).toBe("done");
    expect(status.get(endsToday.id)).toBe("selling");
    expect(status.get(overnight.id)).toBe("selling");
  });
});

describe("funciones internas", () => {
  it.each(["finalize_past_events", "new_ticket_code"])("%s no se puede llamar desde la API", async (fn) => {
    const user = await createUser("admin");
    expectDenied(await user.client.rpc(fn));
  });
});
