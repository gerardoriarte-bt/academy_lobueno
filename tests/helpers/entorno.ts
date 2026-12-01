// Se ejecuta antes de cada archivo de test: apunta la app a la base de pruebas.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://academia:academia_local@localhost:54340/academia_test";
process.env.AUTH_TEST_PROVIDER = "1";
// Contenido de prueba: los tests no dependen del contenido real (que está `pendiente` de verificar).
// Los tests de contenido real lo piden explícito (`cargarContenido(path.join(cwd, "content"))`).
process.env.CONTENT_DIR = `${process.cwd()}/tests/fixtures/content-app`;
delete process.env.CONTENIDO_PENDIENTE_ABIERTO;
// MinIO local (docker compose). Bucket propio de los tests; `TEST_S3_BUCKET` permite aislar una corrida.
process.env.S3_ENDPOINT = process.env.TEST_S3_ENDPOINT ?? "http://127.0.0.1:54341";
process.env.S3_ACCESS_KEY = "academia";
process.env.S3_SECRET_KEY = "academia_local_minio";
process.env.S3_REGION = "us-east-1";
process.env.S3_BUCKET = process.env.TEST_S3_BUCKET ?? "academia-test";
process.env.S3_FORCE_PATH_STYLE = "1";
delete process.env.S3_PUBLIC_ENDPOINT;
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
