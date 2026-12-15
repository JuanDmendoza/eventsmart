import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const { CAPTCHA_ERROR, CAPTCHA_UNAVAILABLE, captchaError } = await import("@/lib/captcha");

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubEnv("TURNSTILE_SECRET_KEY", "secreto");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("captchaError", () => {
  it("null con un token válido; CAPTCHA_ERROR sin token o si Cloudflare lo rechaza", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ success: true }));
    expect(await captchaError("tok")).toBeNull();
    expect(await captchaError(undefined)).toBe(CAPTCHA_ERROR);
    fetchMock.mockResolvedValueOnce(Response.json({ success: false, "error-codes": ["invalid-input-response"] }));
    expect(await captchaError("tok")).toBe(CAPTCHA_ERROR);
  });

  it("en producción falla cerrado si Cloudflare no responde", async () => {
    vi.stubEnv("NODE_ENV", "production");
    fetchMock.mockRejectedValueOnce(new Error("timeout"));
    expect(await captchaError("tok")).toBe(CAPTCHA_UNAVAILABLE);
  });

  it("en desarrollo deja pasar si Cloudflare no responde", async () => {
    vi.stubEnv("NODE_ENV", "development");
    fetchMock.mockRejectedValueOnce(new Error("timeout"));
    expect(await captchaError("tok")).toBeNull();
  });
});
