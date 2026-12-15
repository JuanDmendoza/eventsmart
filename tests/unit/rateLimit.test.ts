import { describe, expect, it } from "vitest";
import { createRateLimiter } from "@/lib/rateLimit";

describe("createRateLimiter", () => {
  it("deja pasar hasta el máximo por clave dentro de la ventana", () => {
    const take = createRateLimiter(2, 1000);
    expect(take("a", 0)).toBe(true);
    expect(take("a", 10)).toBe(true);
    expect(take("a", 20)).toBe(false);
    expect(take("b", 20)).toBe(true); // otra clave, otra cuenta
  });

  it("la ventana se desliza: al vencer el intento más viejo vuelve a haber cupo", () => {
    const take = createRateLimiter(2, 1000);
    take("a", 0);
    take("a", 500);
    expect(take("a", 999)).toBe(false);
    expect(take("a", 1000)).toBe(true);
    expect(take("a", 1001)).toBe(false);
  });
});
