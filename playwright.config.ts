import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
/**
 * Contenido de prueba (tests/fixtures/content-app): los e2e no dependen del contenido real, que está
 * `pendiente` de verificar. La app y los tests (helpers) leen el mismo árbol. Los archivos de public/
 * son los reales.
 */
export const E2E_CONTENT_DIR = path.join(process.cwd(), "tests/fixtures/content-app");
process.env.CONTENT_DIR = E2E_CONTENT_DIR;
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgres://academia:academia_local@localhost:54340/academia_e2e";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  reporter: "list",
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: `http://localhost:${PORT}`, ...devices["Desktop Chrome"] },
  webServer: {
    // Build limpio siempre: la caché de Turbopack no invalida globals.css al cambiarlo y
    // sirve CSS viejo (falso verde/rojo en mutation testing). Visto el 2026-11-30.
    // `next start` corre con NODE_ENV=test porque la app se niega a arrancar con
    // AUTH_TEST_PROVIDER=1 y NODE_ENV=production (el build sí se hace en production).
    command: `rm -rf .next && pnpm build && NODE_ENV=test pnpm exec next start -p ${PORT}`,
    url: `http://localhost:${PORT}/ingresar`,
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      CONTENT_DIR: E2E_CONTENT_DIR,
      DATABASE_URL: E2E_DATABASE_URL,
      AUTH_TEST_PROVIDER: "1",
      AUTH_SECRET: "secreto-solo-para-e2e-no-es-real",
      NEXTAUTH_URL: `http://localhost:${PORT}`,
      AUTH_GOOGLE_ID: "id-falso-solo-e2e",
      AUTH_GOOGLE_SECRET: "secreto-falso-solo-e2e",
      AUTH_TRUST_HOST: "true",
      SUPERADMIN_EMAIL: "ger-e2e@academia.test",
      S3_ENDPOINT: "http://127.0.0.1:54341",
      S3_ACCESS_KEY: "academia",
      S3_SECRET_KEY: "academia_local_minio",
      S3_REGION: "us-east-1",
      S3_BUCKET: process.env.E2E_S3_BUCKET ?? "academia-e2e",
      S3_FORCE_PATH_STYLE: "1",
    },
  },
});
