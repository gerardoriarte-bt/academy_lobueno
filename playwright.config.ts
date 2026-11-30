import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, ...devices["Desktop Chrome"] },
  webServer: {
    // Build limpio siempre: la caché de Turbopack no invalida globals.css al cambiarlo y
    // sirve CSS viejo (falso verde/rojo en mutation testing). Visto el 2026-11-30.
    command: `rm -rf .next && pnpm build && pnpm exec next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
