import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays, clockOf, formatDateTime, formatDayLong, formatDayShort, localDay, monthShort } from "@/lib/dates";
import { DOC_RE, initialsOf, isDocFormat, normalize } from "@/lib/text";

afterEach(() => {
  vi.useRealTimers();
});

describe("lib/dates (hora de Colombia)", () => {
  it("formatea días sin correrlos por la zona horaria", () => {
    expect(formatDayShort("2026-11-30")).toBe("30 Nov 2026");
    expect(formatDayLong("2026-10-24")).toBe("24 Octubre 2026");
    expect(monthShort(1)).toBe("Ene");
  });

  it("suma días cruzando mes y año", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("convierte instantes UTC a fecha y hora de Bogotá (UTC-5)", () => {
    expect(localDay("2026-12-11T03:00:00Z")).toBe("2026-12-10");
    expect(clockOf("2026-12-11T00:41:50Z")).toBe("19:41:50");
    expect(formatDateTime("2026-10-24T19:15:00Z")).toBe("24 Oct 2026, 14:15");
  });
});

describe("lib/text", () => {
  it("iniciales de las dos primeras palabras", () => {
    expect(initialsOf("  sofía velázquez ruiz ")).toBe("SV");
    expect(initialsOf("Ana")).toBe("A");
    expect(initialsOf("")).toBe("");
  });

  it("normaliza documentos y códigos", () => {
    expect(normalize("10.892.441-k")).toBe("10892441K");
  });

  it("valida el documento con la misma regla que la base", () => {
    expect(isDocFormat("10.892.441-k")).toBe(true);
    expect(isDocFormat("12345")).toBe(true);
    expect(isDocFormat("AB123456")).toBe(true); // pasaporte: la regla anterior del staff lo rechazaba
    expect(isDocFormat("1234")).toBe(false);
    expect(isDocFormat("123456789012345678901")).toBe(false);
    expect(DOC_RE.test("abc12")).toBe(false); // la base exige mayúsculas: las acciones las convierten antes
  });
});
