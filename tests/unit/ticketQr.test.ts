import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readTicketQr, ticketQrHash, ticketQrPayload } from "@/lib/ticketQr";

const SECRET = "a".repeat(32) + "-clave-de-prueba";
const CODE = "TKT-7KQ2M9XHTA";

beforeEach(() => {
  vi.stubEnv("TICKET_QR_SECRET", SECRET);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("ticketQrPayload", () => {
  it('tiene la forma "EVENTSMART:<código>.<firma de 24 hex>"', () => {
    expect(ticketQrPayload(CODE)).toMatch(/^EVENTSMART:TKT-7KQ2M9XHTA\.[0-9a-f]{24}$/);
  });

  it("es determinista y cambia con el código", () => {
    expect(ticketQrPayload(CODE)).toBe(ticketQrPayload(CODE));
    expect(ticketQrPayload(CODE)).not.toBe(ticketQrPayload("TKT-AAAAAAAAAA"));
  });

  it("cambia con la clave", () => {
    const a = ticketQrPayload(CODE);
    vi.stubEnv("TICKET_QR_SECRET", "b".repeat(40));
    expect(ticketQrPayload(CODE)).not.toBe(a);
  });

  it("exige TICKET_QR_SECRET de al menos 32 caracteres", () => {
    vi.stubEnv("TICKET_QR_SECRET", "");
    expect(() => ticketQrPayload(CODE)).toThrow(/TICKET_QR_SECRET/);
    vi.stubEnv("TICKET_QR_SECRET", "corta");
    expect(() => ticketQrPayload(CODE)).toThrow(/TICKET_QR_SECRET/);
  });
});

describe("readTicketQr", () => {
  it("acepta un QR firmado por la app", () => {
    expect(readTicketQr(ticketQrPayload(CODE))).toEqual({ kind: "signed", code: CODE });
  });

  it("tolera espacios y mayúsculas/minúsculas (lector USB con Bloq Mayús)", () => {
    const qr = ticketQrPayload(CODE);
    expect(readTicketQr(`  ${qr}\n`)).toEqual({ kind: "signed", code: CODE });
    expect(readTicketQr(qr.toUpperCase())).toEqual({ kind: "signed", code: CODE });
    expect(readTicketQr(qr.toLowerCase())).toEqual({ kind: "signed", code: CODE });
  });

  it("rechaza una firma alterada", () => {
    const qr = ticketQrPayload(CODE);
    const last = qr.at(-1) === "0" ? "1" : "0";
    expect(readTicketQr(qr.slice(0, -1) + last)).toEqual({ kind: "forged" });
  });

  it("rechaza la firma de otro boleto", () => {
    const other = ticketQrPayload("TKT-AAAAAAAAAA");
    const sig = other.slice(other.lastIndexOf(".") + 1);
    expect(readTicketQr(`EVENTSMART:${CODE}.${sig}`)).toEqual({ kind: "forged" });
  });

  it("rechaza un QR firmado con otra clave", () => {
    const qr = ticketQrPayload(CODE);
    vi.stubEnv("TICKET_QR_SECRET", "c".repeat(40));
    expect(readTicketQr(qr)).toEqual({ kind: "forged" });
  });

  it.each([
    ["sin firma", `EVENTSMART:${CODE}`],
    ["firma vacía", `EVENTSMART:${CODE}.`],
    ["solo el prefijo", "EVENTSMART:"],
    ["firma corta", `EVENTSMART:${CODE}.abc123`],
    ["firma no hex", `EVENTSMART:${CODE}.${"z".repeat(24)}`],
    ["código con caracteres raros", `EVENTSMART:TKT_99.${"0".repeat(24)}`],
    ["código demasiado largo", `EVENTSMART:${"A".repeat(41)}.${"0".repeat(24)}`],
  ])("con el prefijo de EventSmart pero %s es falsificado", (_label, input) => {
    expect(readTicketQr(input)).toEqual({ kind: "forged" });
  });

  it.each([
    ["código tecleado", CODE],
    ["documento", "1.020.304-K"],
    ["QR de otra app", "https://example.com/?ticket=TKT-1"],
    ["vacío", "   "],
  ])("un %s no es un QR de EventSmart", (_label, input) => {
    expect(readTicketQr(input)).toEqual({ kind: "plain" });
  });
});

describe("ticketQrHash", () => {
  it("es el SHA-256 del contenido completo del QR (lo que compara el modo sin conexión)", () => {
    const expected = createHash("sha256").update(ticketQrPayload(CODE)).digest("hex");
    expect(ticketQrHash(CODE)).toBe(expected);
  });

  it("no contiene la firma ni el código en claro", () => {
    const hash = ticketQrHash(CODE);
    const qr = ticketQrPayload(CODE);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(qr.slice(qr.lastIndexOf(".") + 1));
    expect(hash).not.toContain(CODE);
  });
});
