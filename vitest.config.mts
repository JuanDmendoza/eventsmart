import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL(".", import.meta.url));

/**
 * Dos proyectos:
 * - unit: lógica pura (QR firmados, modo sin conexión, reglas de boletos). Sin red ni base.
 *     npm test
 * - db: funciones y políticas RLS de supabase/schema.sql contra un Supabase LOCAL (Docker).
 *     npx supabase start   y luego   npm run test:db
 */
const shared = {
  resolve: {
    alias: {
      "@/": `${root}/`,
      // "server-only" solo existe dentro de Next; en los tests es un módulo vacío.
      "server-only": `${root}/tests/stubs/server-only.ts`,
    },
  },
};

export default defineConfig({
  test: {
    projects: [
      {
        ...shared,
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.ts"],
          environment: "node",
        },
      },
      {
        ...shared,
        test: {
          name: "db",
          include: ["tests/db/**/*.test.ts"],
          environment: "node",
          globalSetup: ["tests/db/globalSetup.ts"],
          // Todos los archivos usan la misma base: uno a la vez.
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 120_000,
        },
      },
    ],
  },
});
