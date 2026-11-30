// Se ejecuta antes de cada archivo de test: apunta la app a la base de pruebas.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://academia:academia_local@localhost:54340/academia_test";
process.env.AUTH_TEST_PROVIDER = "1";
(process.env as Record<string, string>).NODE_ENV = "test";
process.env.AUTH_SECRET = "secreto-solo-para-tests-no-es-real";
process.env.NEXTAUTH_URL = "http://localhost:3100";

// `next/headers` solo existe dentro de una petición de Next. En los tests se sirve desde el mismo
// jar que usa el parche CJS de next-headers.ts, para que el código de la app (ESM) y next-auth
// (CJS) vean las mismas cookies.
import { vi } from "vitest";
vi.mock("next/headers", async () => {
  const { cookiesActuales } = await import("./next-headers.ts");
  const lista = () => Object.entries(cookiesActuales.cookies).map(([name, value]) => ({ name, value }));
  return {
    cookies: async () => ({
      getAll: lista,
      get: (n: string) => lista().find((c) => c.name === n),
    }),
    headers: async () => new Headers({ host: "localhost:3100" }),
  };
});
