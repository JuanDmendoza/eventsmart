import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eventImagePublicId, incidentPhotoPublicId, incidentPhotoViewUrl, signIncidentPhotoUpload, storedIncidentPhoto } from "@/lib/cloudinary";

/* URLs de Cloudinary: qué se acepta, qué se guarda y cómo se firman las fotos de incidencias. */

const CLOUD = "democloud";
const SECRET = "secreto-de-prueba";
const BASE = `https://res.cloudinary.com/${CLOUD}/image`;
const UUID = "0b6a1c9e-1111-4a2b-9c3d-123456789abc";

beforeAll(() => {
  vi.stubEnv("CLOUDINARY_URL", `cloudinary://123456:${SECRET}@${CLOUD}`);
});
afterAll(() => {
  vi.unstubAllEnvs();
});

/** Firma de la API de Cloudinary, calculada aparte para comparar. */
const apiSignature = (params: Record<string, string>) =>
  createHash("sha1")
    .update(
      Object.keys(params)
        .filter((k) => k !== "api_key" && k !== "signature")
        .sort()
        .map((k) => `${k}=${params[k]}`)
        .join("&") + SECRET,
    )
    .digest("hex");

describe("URLs aceptadas", () => {
  it("imágenes de eventos: solo públicas de nuestra carpeta", () => {
    expect(eventImagePublicId(`${BASE}/upload/v17/eventsmart/events/${UUID}.jpg`)).toBe(`eventsmart/events/${UUID}`);
    expect(eventImagePublicId(`${BASE}/authenticated/v17/eventsmart/events/${UUID}.jpg`)).toBeNull();
    expect(eventImagePublicId(`${BASE}/upload/v17/eventsmart/incidents/${UUID}.jpg`)).toBeNull();
    expect(eventImagePublicId(`https://res.cloudinary.com/otra/image/upload/eventsmart/events/${UUID}.jpg`)).toBeNull();
    expect(eventImagePublicId(`${BASE}/upload/w_100/eventsmart/events/${UUID}.jpg`)).toBeNull();
  });

  it("fotos de incidencias: públicas (antiguas) y authenticated, con o sin firma de entrega", () => {
    for (const url of [
      `${BASE}/upload/v17/eventsmart/incidents/${UUID}.jpg`,
      `${BASE}/authenticated/v17/eventsmart/incidents/${UUID}.jpg`,
      `${BASE}/authenticated/s--Ab12_-Cd--/v17/eventsmart/incidents/${UUID}.jpg`,
    ]) {
      expect(incidentPhotoPublicId(url)).toBe(`eventsmart/incidents/${UUID}`);
    }
    expect(incidentPhotoPublicId(`${BASE}/authenticated/v17/eventsmart/incidents/../events/${UUID}.jpg`)).toBeNull();
  });
});

describe("storedIncidentPhoto", () => {
  it("quita la firma de entrega: lo guardado no sirve para ver la foto", () => {
    expect(storedIncidentPhoto(`${BASE}/authenticated/s--Ab12_-Cd--/v17/eventsmart/incidents/${UUID}.JPG`)).toBe(
      `${BASE}/authenticated/v17/eventsmart/incidents/${UUID}.jpg`,
    );
  });

  it("rechaza URLs ajenas", () => {
    expect(storedIncidentPhoto(`${BASE}/upload/v17/eventsmart/events/${UUID}.jpg`)).toBeNull();
    expect(storedIncidentPhoto("https://ejemplo.com/foto.jpg")).toBeNull();
  });
});

describe("incidentPhotoViewUrl", () => {
  it("las fotos públicas antiguas se devuelven igual", () => {
    const url = `${BASE}/upload/v17/eventsmart/incidents/${UUID}.jpg`;
    expect(incidentPhotoViewUrl(url)).toBe(url);
  });

  it("las authenticated van por un enlace de descarga firmado que caduca", () => {
    vi.useFakeTimers({ now: new Date("2026-12-13T15:20:00Z") });
    try {
      const view = new URL(incidentPhotoViewUrl(`${BASE}/authenticated/v17/eventsmart/incidents/${UUID}.png`)!);
      expect(view.origin + view.pathname).toBe(`https://api.cloudinary.com/v1_1/${CLOUD}/image/download`);
      const p = Object.fromEntries(view.searchParams);
      expect(p).toMatchObject({ public_id: `eventsmart/incidents/${UUID}`, format: "png", type: "authenticated", api_key: "123456" });

      // Franja de una hora: 15:00 UTC; caduca dos horas después.
      const bucket = Date.UTC(2026, 11, 13, 15) / 1000;
      expect(Number(p.timestamp)).toBe(bucket);
      expect(Number(p.expires_at)).toBe(bucket + 7200);
      expect(p.signature).toBe(apiSignature(p));

      // Dentro de la misma hora la URL no cambia (el panel no vuelve a bajar la imagen en cada recarga).
      vi.setSystemTime(new Date("2026-12-13T15:59:00Z"));
      expect(incidentPhotoViewUrl(`${BASE}/authenticated/v17/eventsmart/incidents/${UUID}.png`)).toBe(view.toString());
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("signIncidentPhotoUpload", () => {
  it("firma una subida authenticated a la carpeta de incidencias", () => {
    const { uploadUrl, fields } = signIncidentPhotoUpload();
    expect(uploadUrl).toBe(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`);
    expect(fields.type).toBe("authenticated");
    expect(fields.public_id).toMatch(/^eventsmart\/incidents\/[0-9a-f-]{36}$/);
    expect(fields.signature).toBe(apiSignature(fields));
  });
});
