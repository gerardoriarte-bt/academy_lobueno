import { defineConfig, devices } from "@playwright/test";

const PORT = 3101;
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgres://academia:academia_local@localhost:54340/academia_e2e";

/**
 * Proyecto aparte: build de PRODUCCIÓN sin AUTH_TEST_PROVIDER (la variable va vacía a propósito:
 * .env.local la trae en 1 y un valor ya definido en el entorno no se pisa). Comprueba que el login
 * de pruebas NO existe y que la app se niega a arrancar con la combinación peligrosa.
 */
export default defineConfig({
  testDir: "tests/e2e-prod",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: `http://localhost:${PORT}`, ...devices["Desktop Chrome"] },
  webServer: {
    command: `rm -rf .next && pnpm build && pnpm exec next start -p ${PORT}`,
    url: `http://localhost:${PORT}/ingresar`,
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      DATABASE_URL: E2E_DATABASE_URL,
      AUTH_TEST_PROVIDER: "",
      AUTH_SECRET: "secreto-solo-para-e2e-no-es-real",
      NEXTAUTH_URL: `http://localhost:${PORT}`,
      AUTH_TRUST_HOST: "true",
      // Falsos: solo para que /api/auth/signin/google arme la redirección y emita sus cookies.
      AUTH_GOOGLE_ID: "id-falso-solo-e2e",
      AUTH_GOOGLE_SECRET: "secreto-falso-solo-e2e",
      SUPERADMIN_EMAIL: "ger-e2e@academia.test",
      CONTACTOS_SOPORTE: "Soporte Uno <soporte-uno@academia.test>; Soporte Dos <soporte-dos@academia.test>",
      // Vacías a propósito: .env.local las trae y en producción la app se niega a arrancar con ellas.
      CONTENIDO_PENDIENTE_ABIERTO: "",
      MODO_DEMO: "",
      S3_ENDPOINT: "http://127.0.0.1:54341",
      S3_ACCESS_KEY: "academia",
      S3_SECRET_KEY: "academia_local_minio",
      S3_REGION: "us-east-1",
      S3_BUCKET: process.env.E2E_S3_BUCKET ?? "academia-e2e",
      S3_FORCE_PATH_STYLE: "1",
    },
  },
});
