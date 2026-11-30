import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { conBase } from "../e2e/helpers";
import { PARTICIPANTE, SUPERADMIN } from "../e2e/global-setup";

test.describe("I1 + entorno · build de producción sin AUTH_TEST_PROVIDER", () => {
  test("barrera (a): la ruta /api/test-login no está en el build", () => {
    const manifiesto = JSON.parse(readFileSync(".next/server/app-paths-manifest.json", "utf8")) as Record<string, string>;
    const rutas = Object.keys(manifiesto);
    expect(rutas.some((r) => r.startsWith("/api/auth/"))).toBe(true); // el manifiesto no está vacío
    expect(rutas.filter((r) => r.includes("test-login"))).toEqual([]);
  });

  test("POST /api/test-login da 404, sin cookie ni sesión, aunque el email sea el del superadmin", async ({ request }) => {
    const antes = await conBase(async (sql) => (await sql`select count(*)::int as n from sessions`)[0].n as number);
    for (const email of [SUPERADMIN, PARTICIPANTE]) {
      const r = await request.post("/api/test-login", { form: { email }, maxRedirects: 0 });
      expect(r.status()).toBe(404);
      expect(r.headers()["set-cookie"]).toBeUndefined();
    }
    const despues = await conBase(async (sql) => (await sql`select count(*)::int as n from sessions`)[0].n as number);
    expect(despues).toBe(antes);
  });

  test("la pantalla de ingreso no ofrece el ingreso de prueba", async ({ page }) => {
    await page.goto("/ingresar");
    await expect(page.getByRole("button", { name: "Ingresar con Google" })).toBeVisible();
    await expect(page.getByText("Ingreso de prueba")).toHaveCount(0);
  });

  test("I25 · las cookies de next-auth del build de producción salen HttpOnly, SameSite=Lax y Secure con prefijo (NEXTAUTH_URL es http)", async ({ request }) => {
    // El login real necesita Google; aquí se leen las cookies que el build SÍ emite sin él.
    const csrf = await request.get("/api/auth/csrf");
    const { csrfToken } = (await csrf.json()) as { csrfToken: string };
    const signin = await request.post("/api/auth/signin/google", {
      form: { csrfToken, callbackUrl: "/", json: "true" },
      headers: { cookie: csrf.headersArray().filter((h) => h.name.toLowerCase() === "set-cookie").map((h) => h.value.split(";")[0]).join("; ") },
      maxRedirects: 0,
    });
    const todas = [...csrf.headersArray(), ...signin.headersArray()]
      .filter((h) => h.name.toLowerCase() === "set-cookie")
      .flatMap((h) => h.value.split(/\n/));
    expect(todas.length).toBeGreaterThanOrEqual(2);
    const nombres = todas.map((c) => c.split("=")[0]);
    expect(nombres).toContain("__Host-next-auth.csrf-token");
    expect(nombres).toContain("__Secure-next-auth.state");
    for (const c of todas) {
      const a = c.split(";").map((x) => x.trim().toLowerCase());
      expect(a, c).toContain("httponly");
      expect(a, c).toContain("samesite=lax");
      expect(a, c).toContain("secure");
      expect(c, c).toMatch(/^__(Secure|Host)-/);
    }
  });

  test("con NODE_ENV=production y AUTH_TEST_PROVIDER=1 el proceso TERMINA (no queda vivo con 500)", async () => {
    // El reloj interno (45 s) es MENOR que el timeout de Playwright (90 s) y el hijo se mata SIEMPRE.
    test.setTimeout(90_000);
    const hijo = spawn("pnpm", ["exec", "next", "start", "-p", "3102"], {
      env: { ...process.env, NODE_ENV: "production", AUTH_TEST_PROVIDER: "1", AUTH_SECRET: "x", NEXTAUTH_URL: "http://localhost:3102" },
      detached: true,
    });
    const matar = () => {
      try {
        if (hijo.pid) process.kill(-hijo.pid, "SIGKILL"); // todo el grupo: pnpm + node
      } catch {
        /* ya terminó */
      }
    };
    try {
      const salida = await new Promise<{ codigo: number | null; log: string }>((resolver, rechazar) => {
        let log = "";
        hijo.stdout.on("data", (d) => (log += String(d)));
        hijo.stderr.on("data", (d) => (log += String(d)));
        const reloj = setTimeout(() => rechazar(new Error(`El proceso sigue vivo tras 45 s:\n${log}`)), 45_000);
        hijo.on("exit", (codigo) => {
          clearTimeout(reloj);
          resolver({ codigo, log });
        });
      });
      expect(salida.codigo).not.toBe(0);
      expect(salida.codigo).not.toBeNull();
      expect(salida.log).toMatch(/AUTH_TEST_PROVIDER/);
    } finally {
      matar();
    }
  });
});
