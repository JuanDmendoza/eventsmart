import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadManifest,
  loadQueue,
  MANIFEST_MAX_AGE_MS,
  saveManifest,
  saveQueue,
  validateOffline,
  drainQueue,
  type OfflineManifest,
  type QueuedScan,
} from "@/app/staff/_lib/offline";
import { ticketQrHash, ticketQrPayload } from "@/lib/ticketQr";
import type { OfflineTicket, SyncResult } from "@/lib/services/tickets";
import type { ScanRecord } from "@/lib/types";

/** localStorage en memoria (Node no lo trae sin opciones). */
class MemoryStorage {
  private map = new Map<string, string>();
  getItem = (k: string) => this.map.get(k) ?? null;
  setItem = (k: string, v: string) => void this.map.set(k, String(v));
  removeItem = (k: string) => void this.map.delete(k);
  clear = () => this.map.clear();
  key = (i: number) => [...this.map.keys()][i] ?? null;
  get length() {
    return this.map.size;
  }
}

const GATE = "gate-1";

const ticket = (code: string, doc: string, status: OfflineTicket["status"] = "Confirmado"): OfflineTicket => ({
  code,
  holder: `Titular ${code}`,
  doc,
  pass: "General",
  zone: "General",
  gate: "Puerta 1 · Norte",
  adult: true,
  status,
  qrHash: ticketQrHash(code),
});

const manifestWith = (tickets: OfflineTicket[], extra: Partial<OfflineManifest> = {}): OfflineManifest => ({
  gateId: GATE,
  eventId: "event-1",
  paused: false,
  closed: null,
  generatedAt: Date.now(),
  tickets,
  ...extra,
});

beforeEach(() => {
  vi.stubEnv("TICKET_QR_SECRET", "x".repeat(40));
  vi.stubGlobal("localStorage", new MemoryStorage());
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("validateOffline con QR", () => {
  it("deja entrar con un QR auténtico y marca el boleto en la copia, sin modificar la original", async () => {
    const m = manifestWith([ticket("TKT-AAAAAAAAAA", "1020304")]);
    const { record, manifest } = await validateOffline(m, ticketQrPayload("TKT-AAAAAAAAAA"), "qr", 1);

    expect(record).toMatchObject({ status: "valid", offline: true, method: "qr", id: 1 });
    expect(record.ticket?.code).toBe("TKT-AAAAAAAAAA");
    expect(manifest.tickets[0].status).toBe("Ingresado");
    expect(m.tickets[0].status).toBe("Confirmado");
  });

  it("el segundo escaneo del mismo QR es un reingreso", async () => {
    const qr = ticketQrPayload("TKT-AAAAAAAAAA");
    const first = await validateOffline(manifestWith([ticket("TKT-AAAAAAAAAA", "1020304")]), qr, "qr", 1);
    const second = await validateOffline(first.manifest, qr, "qr", 2);
    expect(second.record.status).toBe("used");
  });

  it("acepta el QR en mayúsculas o minúsculas (lector USB)", async () => {
    const m = manifestWith([ticket("TKT-AAAAAAAAAA", "1020304")]);
    const qr = ticketQrPayload("TKT-AAAAAAAAAA");
    expect((await validateOffline(m, qr.toUpperCase(), "qr", 1)).record.status).toBe("valid");
    expect((await validateOffline(m, qr.toLowerCase(), "qr", 2)).record.status).toBe("valid");
  });

  it("no expone el hash del QR ni el estado en la lectura", async () => {
    const m = manifestWith([ticket("TKT-AAAAAAAAAA", "1020304")]);
    const { record } = await validateOffline(m, ticketQrPayload("TKT-AAAAAAAAAA"), "qr", 1);
    expect(record.ticket).not.toHaveProperty("qrHash");
    expect(record.ticket).not.toHaveProperty("status");
  });

  it("rechaza como falsificado un QR con firma alterada", async () => {
    const m = manifestWith([ticket("TKT-AAAAAAAAAA", "1020304")]);
    const qr = ticketQrPayload("TKT-AAAAAAAAAA");
    const forged = qr.slice(0, -1) + (qr.at(-1) === "0" ? "1" : "0");
    const { record, manifest } = await validateOffline(m, forged, "qr", 1);
    expect(record).toMatchObject({ status: "invalid", reason: "forged" });
    expect(manifest.tickets[0].status).toBe("Confirmado");
  });

  it("rechaza un QR auténtico de un boleto que no es de este evento", async () => {
    const m = manifestWith([ticket("TKT-AAAAAAAAAA", "1020304")]);
    const { record } = await validateOffline(m, ticketQrPayload("TKT-BBBBBBBBBB"), "qr", 1);
    expect(record).toMatchObject({ status: "invalid", reason: "forged" });
  });

  it("rechaza un QR sin firma", async () => {
    const m = manifestWith([ticket("TKT-AAAAAAAAAA", "1020304")]);
    const { record } = await validateOffline(m, "EVENTSMART:TKT-AAAAAAAAAA", "qr", 1);
    expect(record).toMatchObject({ status: "invalid", reason: "forged" });
  });

  it("la cámara no acepta QR que no sean de EventSmart, aunque coincidan con un código", async () => {
    const m = manifestWith([ticket("TKT-AAAAAAAAAA", "1020304")]);
    const { record } = await validateOffline(m, "TKT-AAAAAAAAAA", "qr", 1);
    expect(record).toMatchObject({ status: "invalid", reason: "forged" });
  });

  it("un boleto cancelado no entra", async () => {
    const m = manifestWith([ticket("TKT-AAAAAAAAAA", "1020304", "Cancelado")]);
    const { record } = await validateOffline(m, ticketQrPayload("TKT-AAAAAAAAAA"), "qr", 1);
    expect(record).toMatchObject({ status: "invalid", reason: "cancelled" });
  });
});

describe("validateOffline manual (código o documento)", () => {
  it("encuentra por código sin importar guiones ni mayúsculas", async () => {
    const m = manifestWith([ticket("TKT-AAAAAAAAAA", "1020304")]);
    expect((await validateOffline(m, "tkt aaaaaaaaaa", "manual", 1)).record.status).toBe("valid");
  });

  it("encuentra por documento con o sin puntos", async () => {
    const m = manifestWith([ticket("TKT-AAAAAAAAAA", "1020304")]);
    expect((await validateOffline(m, "1.020.304", "manual", 1)).record.status).toBe("valid");
  });

  it("si la persona tiene varios boletos, usa primero uno sin usar", async () => {
    const m = manifestWith([
      ticket("TKT-AAAAAAAAAA", "1020304", "Ingresado"),
      ticket("TKT-BBBBBBBBBB", "1020304", "Cancelado"),
      ticket("TKT-CCCCCCCCCC", "1020304", "Confirmado"),
    ]);
    const { record, manifest } = await validateOffline(m, "1020304", "manual", 1);
    expect(record.status).toBe("valid");
    expect(record.ticket?.code).toBe("TKT-CCCCCCCCCC");
    expect(manifest.tickets.map((t) => t.status)).toEqual(["Ingresado", "Cancelado", "Ingresado"]);
  });

  it("lo que no coincide con nada es inválido sin motivo especial", async () => {
    const m = manifestWith([ticket("TKT-AAAAAAAAAA", "1020304")]);
    const { record } = await validateOffline(m, "9999999", "manual", 1);
    expect(record.status).toBe("invalid");
    expect(record.reason).toBeUndefined();
  });

  it("una entrada vacía no coincide con nada", async () => {
    const m = manifestWith([ticket("TKT-AAAAAAAAAA", "1020304")]);
    expect((await validateOffline(m, " -. ", "manual", 1)).record.status).toBe("invalid");
  });
});

describe("validateOffline con la puerta cerrada", () => {
  it("validación pausada por el admin", async () => {
    const m = manifestWith([ticket("TKT-AAAAAAAAAA", "1020304")], { paused: true });
    const { record, manifest } = await validateOffline(m, ticketQrPayload("TKT-AAAAAAAAAA"), "qr", 1);
    expect(record).toMatchObject({ status: "invalid", reason: "paused" });
    expect(manifest.tickets[0].status).toBe("Confirmado");
  });

  it("evento fuera de fecha: muestra el motivo", async () => {
    const m = manifestWith([ticket("TKT-AAAAAAAAAA", "1020304")], { closed: "El evento ya terminó" });
    const { record } = await validateOffline(m, ticketQrPayload("TKT-AAAAAAAAAA"), "qr", 1);
    expect(record).toMatchObject({ status: "invalid", reason: "closed", detail: "El evento ya terminó" });
  });
});

describe("copia local y cola", () => {
  it("guarda y lee la copia de la puerta", () => {
    const m = manifestWith([ticket("TKT-AAAAAAAAAA", "1020304")]);
    expect(saveManifest(m)).toBe(true);
    expect(loadManifest(GATE)).toEqual(m);
    expect(loadManifest("otra-puerta")).toBeNull();
  });

  it("descarta (y borra) una copia de más de 24 horas", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T12:00:00Z"));
    saveManifest(manifestWith([ticket("TKT-AAAAAAAAAA", "1020304")]));
    vi.setSystemTime(Date.now() + MANIFEST_MAX_AGE_MS + 1);
    expect(loadManifest(GATE)).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("al refrescar la copia conserva como ingresados los boletos de la cola sin sincronizar", () => {
    const queued: QueuedScan[] = [
      { localId: 1, input: "x", method: "qr", at: Date.now(), status: "valid", code: "TKT-AAAAAAAAAA" },
      { localId: 2, input: "y", method: "qr", at: Date.now(), status: "invalid", code: "TKT-BBBBBBBBBB" },
    ];
    saveQueue(GATE, queued);
    saveManifest(manifestWith([ticket("TKT-AAAAAAAAAA", "1"), ticket("TKT-BBBBBBBBBB", "2")]));
    expect(loadManifest(GATE)?.tickets.map((t) => t.status)).toEqual(["Ingresado", "Confirmado"]);
  });

  it("una cola vacía se borra del almacenamiento", () => {
    saveQueue(GATE, [{ localId: 1, input: "x", method: "manual", at: 1, status: "valid" }]);
    expect(loadQueue(GATE)).toHaveLength(1);
    saveQueue(GATE, []);
    expect(loadQueue(GATE)).toEqual([]);
    expect(localStorage.length).toBe(0);
  });

  it("un valor corrupto en el almacenamiento se trata como vacío", () => {
    localStorage.setItem(`eventsmart:offline:manifest:${GATE}`, "{no es json");
    expect(loadManifest(GATE)).toBeNull();
  });

  it("si el almacenamiento está lleno, saveManifest avisa con false", () => {
    vi.stubGlobal("localStorage", {
      ...new MemoryStorage(),
      getItem: () => null,
      setItem: () => {
        throw new DOMException("QuotaExceededError");
      },
    });
    expect(saveManifest(manifestWith([ticket("TKT-AAAAAAAAAA", "1")]))).toBe(false);
  });
});

describe("drainQueue (sincronización de la cola)", () => {
  const scan = (localId: number, status: QueuedScan["status"]): QueuedScan => ({
    localId,
    input: `TKT-${localId}`,
    method: "manual",
    at: localId,
    status,
  });
  const ok = (status: ScanRecord["status"]): SyncResult => ({
    record: { id: 1, status, input: "x", method: "manual", time: "00:00:00", at: 0 },
  });

  it("envía todo en orden y vacía la cola", async () => {
    saveQueue(GATE, [scan(1, "valid"), scan(2, "invalid")]);
    const sent: number[] = [];
    const progress: number[] = [];
    const r = await drainQueue(GATE, async (q) => (sent.push(q.localId), ok(q.status)), (n) => progress.push(n));
    expect(sent).toEqual([1, 2]);
    expect(progress).toEqual([1, 0]);
    expect(r).toEqual({ conflicts: 0, unrecorded: 0, done: true });
    expect(loadQueue(GATE)).toEqual([]);
  });

  it("sin respuesta del servidor se detiene y deja en cola esa lectura y las siguientes", async () => {
    saveQueue(GATE, [scan(1, "valid"), scan(2, "valid"), scan(3, "valid")]);
    let calls = 0;
    const r = await drainQueue(GATE, async () => {
      if (++calls === 2) throw new TypeError("Failed to fetch");
      return ok("used"); // la primera ya había entrado por otra puerta
    });
    expect(r).toEqual({ conflicts: 1, unrecorded: 0, done: false });
    expect(loadQueue(GATE).map((q) => q.localId)).toEqual([2, 3]);
  });

  it("un rechazo definitivo sale de la cola, no bloquea las siguientes y se avisa si había dejado entrar", async () => {
    saveQueue(GATE, [scan(1, "valid"), scan(2, "invalid"), scan(3, "valid")]);
    const r = await drainQueue(GATE, async (q) => (q.localId < 3 ? { rejected: "El evento ya terminó." } : ok("valid")));
    expect(r).toEqual({ conflicts: 0, unrecorded: 1, done: true });
    expect(loadQueue(GATE)).toEqual([]);
  });
});
