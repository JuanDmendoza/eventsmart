import { describe, expect, it, vi } from "vitest";

// afterLogin es pura; lib/auth también importa la sesión de Supabase, que aquí no se usa.
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const { afterLogin } = await import("@/lib/auth");

describe("afterLogin", () => {
  it("vuelve a una ruta del propio rol, exacta o con subruta", () => {
    expect(afterLogin("staff", "/staff")).toBe("/staff");
    expect(afterLogin("user", "/mis-boletos/TKT-ABC")).toBe("/mis-boletos/TKT-ABC");
  });

  it("no acepta rutas que solo empiezan igual", () => {
    expect(afterLogin("staff", "/staffing")).toBe("/staff");
    expect(afterLogin("user", "/mis-boletos-falsos")).toBe("/mis-boletos");
  });

  it("páginas compartidas para cualquier rol; el admin va a cualquier ruta", () => {
    expect(afterLogin("user", "/eventos/festival")).toBe("/eventos/festival");
    expect(afterLogin("user", "/perfil")).toBe("/perfil");
    expect(afterLogin("user", "/admin")).toBe("/mis-boletos");
    expect(afterLogin("admin", "/staff")).toBe("/staff");
    expect(afterLogin("user", null)).toBe("/mis-boletos");
  });
});
