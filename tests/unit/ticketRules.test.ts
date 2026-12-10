import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { daysUntil, entryClosedReason, lookupVariants, todayLocal } from "@/lib/services/ticketRules";

/** Fija el reloj en un instante UTC. Colombia es UTC-5 todo el año (sin horario de verano). */
const setNow = (iso: string) => vi.setSystemTime(new Date(iso));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("todayLocal / daysUntil (hora de Colombia)", () => {
  it("cuenta días calendario en Colombia", () => {
    setNow("2026-12-10T17:00:00Z"); // 12:00 en Bogotá
    expect(todayLocal()).toBe("2026-12-10");
    expect(daysUntil("2026-12-10")).toBe(0);
    expect(daysUntil("2026-12-11")).toBe(1);
    expect(daysUntil("2026-12-09")).toBe(-1);
    expect(daysUntil("2026-12-24")).toBe(14);
  });

  it("a las 22:00 de Bogotá sigue siendo el mismo día aunque en UTC ya sea mañana", () => {
    setNow("2026-12-11T03:00:00Z"); // 22:00 del 10 en Bogotá
    expect(todayLocal()).toBe("2026-12-10");
    expect(daysUntil("2026-12-11")).toBe(1);
  });

  it("cambia de día a la medianoche de Bogotá (05:00 UTC)", () => {
    setNow("2026-12-11T04:59:59Z");
    expect(daysUntil("2026-12-11")).toBe(1);
    setNow("2026-12-11T05:00:00Z");
    expect(daysUntil("2026-12-11")).toBe(0);
  });

  it("cruza meses y años", () => {
    setNow("2026-12-31T17:00:00Z");
    expect(daysUntil("2027-01-01")).toBe(1);
    expect(daysUntil("2027-03-01")).toBe(60);
  });
});

describe("entryClosedReason (mismas reglas que public.event_accepts_entries)", () => {
  beforeEach(() => setNow("2026-12-10T17:00:00Z"));

  it("un evento finalizado nunca admite ingresos", () => {
    expect(entryClosedReason({ status: "done", starts_on: "2026-12-10", ends_on: "2026-12-10" })).toMatch(/finalizó/);
  });

  it("un evento en curso admite ingresos aunque esté fuera de fecha", () => {
    expect(entryClosedReason({ status: "live", starts_on: "2027-01-05", ends_on: "2027-01-05" })).toBeNull();
    expect(entryClosedReason({ status: "live", starts_on: "2026-01-05", ends_on: "2026-01-05" })).toBeNull();
  });

  it("antes del primer día no admite ingresos y dice cuándo empieza", () => {
    const reason = entryClosedReason({ status: "selling", starts_on: "2026-12-12", ends_on: "2026-12-13" });
    expect(reason).toMatch(/empieza el 12 de diciembre/);
  });

  it("del primer al último día admite ingresos", () => {
    for (const status of ["selling", "upcoming"] as const) {
      expect(entryClosedReason({ status, starts_on: "2026-12-10", ends_on: "2026-12-10" })).toBeNull();
      expect(entryClosedReason({ status, starts_on: "2026-12-08", ends_on: "2026-12-12" })).toBeNull();
    }
  });

  it("después del último día no admite ingresos", () => {
    expect(entryClosedReason({ status: "selling", starts_on: "2026-12-01", ends_on: "2026-12-09" })).toMatch(/terminó/);
  });

  it("usa el día de Bogotá, no el de UTC", () => {
    setNow("2026-12-11T03:00:00Z"); // 22:00 del 10 en Bogotá
    expect(entryClosedReason({ status: "selling", starts_on: "2026-12-11", ends_on: "2026-12-11" })).not.toBeNull();
    expect(entryClosedReason({ status: "selling", starts_on: "2026-12-10", ends_on: "2026-12-10" })).toBeNull();
  });
});

describe("lookupVariants", () => {
  it("un código se busca tal cual y sin guiones", () => {
    const v = lookupVariants("tkt-99214");
    expect(v).toContain("TKT-99214");
    expect(v).toContain("TKT99214");
  });

  it("quita el prefijo de un QR", () => {
    expect(lookupVariants("EVENTSMART:TKT-ABC")).toContain("TKT-ABC");
  });

  it("un documento sin formato genera las formas con guion y con puntos", () => {
    const v = lookupVariants("4892104K");
    expect(v).toEqual(expect.arrayContaining(["4892104K", "4892104-K", "4.892.104-K"]));
  });

  it("un documento con formato se busca tal cual y normalizado", () => {
    const v = lookupVariants(" 4.892.104-k ");
    expect(v).toEqual(expect.arrayContaining(["4.892.104-K", "4892104K", "4892104-K"]));
  });

  it("una cédula colombiana con puntos encuentra la guardada sin puntos", () => {
    expect(lookupVariants("1.020.304.050")).toContain("1020304050");
  });

  it("no repite variantes", () => {
    const v = lookupVariants("TKT-99214");
    expect(new Set(v).size).toBe(v.length);
  });

  it("no agrega lo tecleado con caracteres raros (solo su forma normalizada)", () => {
    const v = lookupVariants("TKT 99214");
    expect(v).toContain("TKT99214");
    expect(v).not.toContain("TKT 99214");
  });

  it.each([
    ["vacío", "   "],
    ["sin letras ni números", "!!!-.."],
    ["más de 40 caracteres", "A".repeat(41)],
  ])("%s no genera búsquedas", (_label, input) => {
    expect(lookupVariants(input)).toEqual([]);
  });
});
