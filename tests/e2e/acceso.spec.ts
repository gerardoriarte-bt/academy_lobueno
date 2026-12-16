import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./base";
import { conBase, emailUnico, entrarComo, invitarEnBase, PARTICIPANTE, SUPERADMIN } from "./helpers";

const usuariosDe = (email: string) =>
  conBase(async (sql) => (await sql`select count(*)::int as n from users where email = ${email}`)[0].n as number);

test.describe("I1 · ingreso y allowlist (proveedor de pruebas, mismo gate)", () => {
  test("un email fuera de la allowlist ve 'Pide acceso' con el soporte y no se crea ningún usuario", async ({ page }) => {
    const intruso = emailUnico("intruso");
    await page.goto("/ingresar");
    await page.getByLabel("Email de prueba").fill(intruso);
    await page.getByRole("button", { name: "Ingresar como prueba" }).click();
    await expect(page).toHaveURL(/\/pide-acceso$/);
    await expect(page.getByRole("heading", { level: 1, name: "Pide acceso" })).toBeVisible();
    await expect(page.getByText("Qué pasó:")).toBeVisible();
    await expect(page.getByText("Qué hacer:")).toBeVisible();
    await expect(page.getByText("A quién escribir:")).toBeVisible();
    expect(await usuariosDe(intruso)).toBe(0);
    await page.goto("/catalogo");
    await expect(page).toHaveURL(/\/ingresar$/);
  });

  test("un email desactivado o sin verificar no entra; uno con mayúsculas y espacios sí", async ({ context }) => {
    const baja = emailUnico("baja");
    const sinVerificar = emailUnico("sinverificar");
    const ok = emailUnico("ok");
    await invitarEnBase(baja);
    await conBase((sql) => sql`update allowlist set activo = false where email = ${baja}`);
    await invitarEnBase(sinVerificar);
    await invitarEnBase(ok);

    expect((await entrarComo(context, baja)).destino).toBe("/pide-acceso");
    expect((await entrarComo(context, sinVerificar, { verificado: "0" })).destino).toBe("/pide-acceso");
    expect(await usuariosDe(baja)).toBe(0);
    expect(await usuariosDe(sinVerificar)).toBe(0);

    expect((await entrarComo(context, `  ${ok.toUpperCase()} `)).destino).toBe("/");
    expect(await usuariosDe(ok)).toBe(1);
  });

  test("la persona con acceso entra y ve Inicio", async ({ page }) => {
    await page.goto("/ingresar");
    await page.getByLabel("Email de prueba").fill(PARTICIPANTE);
    await page.getByRole("button", { name: "Ingresar como prueba" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Salir" }).click();
    await expect(page).toHaveURL(/\/ingresar/);
    await page.goto("/catalogo");
    await expect(page).toHaveURL(/\/ingresar$/);
  });
});

test.describe("I16 · ingreso con teclado", () => {
  test("Tab llega a 'Ingresar con Google' y Enter lanza el flujo (POST a /api/auth/signin/google)", async ({ page }) => {
    // La navegación externa hacia Google se intercepta: aquí solo importa que el botón responde al teclado.
    await page.route("https://accounts.google.com/**", (r) =>
      r.fulfill({ status: 200, contentType: "text/html", body: "<title>Google (simulado)</title>" }),
    );
    await page.goto("/ingresar");
    const boton = page.getByRole("button", { name: "Ingresar con Google" });
    await expect(boton).toBeVisible();
    for (let i = 0; i < 10; i++) {
      if (await boton.evaluate((el) => el === document.activeElement)) break;
      await page.keyboard.press("Tab");
    }
    await expect(boton).toBeFocused();
    const pedido = page.waitForRequest((r) => r.method() === "POST" && r.url().includes("/api/auth/signin/google"));
    await page.keyboard.press("Enter");
    const r = await pedido;
    expect(new URL(r.url()).pathname).toBe("/api/auth/signin/google");
    expect(r.postData() ?? "").toContain("csrfToken=");
  });
});

test.describe("e77 · «Salir» se alcanza y se activa con teclado", () => {
  test("Tab llega a «Salir», Enter cierra la sesión y una página protegida redirige a /ingresar", async ({ context, page }) => {
    await entrarComo(context, PARTICIPANTE);
    await page.goto("/");
    const salir = page.getByRole("button", { name: "Salir" });
    await expect(salir).toBeVisible();
    for (let i = 0; i < 40; i++) {
      if (await salir.evaluate((el) => el === document.activeElement)) break;
      await page.keyboard.press("Tab");
    }
    await expect(salir).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/ingresar/);
    const r = await context.request.get("/catalogo", { maxRedirects: 0 });
    expect(r.status()).toBeGreaterThanOrEqual(300);
    expect(r.status()).toBeLessThan(400);
    expect(new URL(r.headers()["location"], "http://x").pathname).toBe("/ingresar");
  });
});

test.describe("I25 · cookie del login de prueba", () => {
  test("sale HttpOnly y SameSite=Lax", async ({ context }) => {
    const r = await context.request.post("/api/test-login", { form: { email: PARTICIPANTE }, maxRedirects: 0 });
    const cookie = r.headersArray().find((h) => h.name.toLowerCase() === "set-cookie" && h.value.includes("session-token"))?.value ?? "";
    const a = cookie.split(";").map((x) => x.trim().toLowerCase());
    expect(a).toContain("httponly");
    expect(a).toContain("samesite=lax");
    expect(a).toContain("path=/");
  });
});

test.describe("I2 · /admin solo para el superadmin, en el servidor", () => {
  test("un participante recibe 403 en las páginas de admin y en /api/admin/*", async ({ context, page }) => {
    await entrarComo(context, PARTICIPANTE);
    for (const ruta of ["/admin/personas", "/admin/acceso", "/admin/entregas"]) {
      const r = await page.goto(ruta);
      expect(r?.status(), ruta).toBe(403);
      await expect(page.getByRole("heading", { level: 1, name: "Esta sección es solo para administración" })).toBeVisible();
      await expect(page.getByText("Ana Gómez")).toHaveCount(0);
    }
    const api = await context.request.get("/api/admin/allowlist");
    expect(api.status()).toBe(403);
    expect(await api.text()).not.toContain("@");
  });

  test("la pantalla 403 que ve el participante pasa axe a 375 y 1280 px", async ({ context, page }) => {
    await entrarComo(context, PARTICIPANTE);
    for (const ancho of [375, 1280]) {
      await page.setViewportSize({ width: ancho, height: 800 });
      expect((await page.goto("/admin/personas"))?.status()).toBe(403);
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      expect(
        r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id),
      ).toEqual([]);
    }
  });

  test("sin sesión: páginas a /ingresar y API 401", async ({ page, request }) => {
    await page.goto("/admin/acceso");
    await expect(page).toHaveURL(/\/ingresar$/);
    expect((await request.get("/api/admin/allowlist")).status()).toBe(401);
  });

  test("el superadmin entra a Acceso y ve la allowlist", async ({ context, page }) => {
    await entrarComo(context, SUPERADMIN);
    const r = await page.goto("/admin/acceso");
    expect(r?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: "Acceso" })).toBeVisible();
    await expect(page.getByText(PARTICIPANTE, { exact: true })).toBeVisible();
    expect((await context.request.get("/api/admin/allowlist")).status()).toBe(200);
  });
});

test.describe("I22 · el cambio de acceso se aplica en la siguiente request, con la sesión abierta", () => {
  test("el superadmin invita desde Acceso y luego desactiva: la persona queda fuera sin volver a iniciar sesión", async ({
    browser,
  }) => {
    const nueva = emailUnico("nueva");
    const admin = await browser.newContext();
    const adminPage = await admin.newPage();
    await entrarComo(admin, SUPERADMIN);
    await adminPage.goto("/admin/acceso");
    await adminPage.getByLabel("Email de la persona").fill(`  ${nueva.toUpperCase()}  `);
    await adminPage.getByRole("button", { name: "Invitar" }).click();
    await expect(adminPage.getByText("Listo: ya puede ingresar con ese email.")).toBeVisible();
    await expect(adminPage.getByText(nueva, { exact: true })).toBeVisible();

    const persona = await browser.newContext();
    const personaPage = await persona.newPage();
    expect((await entrarComo(persona, nueva)).destino).toBe("/");
    expect((await personaPage.goto("/catalogo"))?.status()).toBe(200);
    await expect(personaPage).toHaveURL(/\/catalogo$/);

    await adminPage.getByRole("button", { name: `Desactivar a ${nueva}` }).click();
    await expect(adminPage.getByText("Acceso desactivado. Ya no puede entrar.")).toBeVisible();

    await personaPage.goto("/catalogo");
    await expect(personaPage).toHaveURL(/\/ingresar$/);
    await admin.close();
    await persona.close();
  });

  test("degradar a un superadmin le quita /admin en su siguiente request", async ({ browser }) => {
    const segundo = emailUnico("super2");
    await invitarEnBase(segundo, "superadmin");
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await entrarComo(ctx, segundo);
    expect((await page.goto("/admin/personas"))?.status()).toBe(200);
    await conBase((sql) => sql`update allowlist set rol = 'participante' where email = ${segundo}`);
    expect((await page.goto("/admin/personas"))?.status()).toBe(403);
    expect((await ctx.request.get("/api/admin/allowlist")).status()).toBe(403);
    await ctx.close();
  });
});

test("I13 · el login queda registrado en events una sola vez por sesión", async ({ context }) => {
  const email = emailUnico("evento");
  await invitarEnBase(email);
  await entrarComo(context, email);
  await context.request.get("/");
  await context.request.get("/catalogo");
  const n = await conBase(
    async (sql) =>
      (
        await sql`select count(*)::int as n from events e join users u on u.id = e.user_id where e.tipo = 'login' and u.email = ${email}`
      )[0].n as number,
  );
  expect(n).toBe(1);
});

test("axe en Acceso con mensaje de resultado visible", async ({ context, page }) => {
  await entrarComo(context, SUPERADMIN);
  await page.goto("/admin/acceso");
  await page.getByLabel("Email de la persona").fill("no-es-un-email@x");
  await page.getByRole("button", { name: "Invitar" }).click();
  await expect(page.getByText(/Ese email no parece válido/)).toBeVisible();
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(
    r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id),
  ).toEqual([]);
});

test("I24 · /ingresar muestra copy claro (y pasa axe) cuando el enlace de cuenta se rechaza", async ({ page }) => {
  for (const [error, texto] of [
    ["Callback", /No pudimos ingresar con esa cuenta de Google/],
    ["OAuthAccountNotLinked", /Esa cuenta de Google no se puede usar aquí/],
    ["SesionAbierta", /Ya hay otra sesión abierta en este navegador/],
  ] as const) {
    await page.goto(`/ingresar?error=${error}`);
    await expect(page.getByRole("alert").getByText(texto)).toBeVisible();
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
  }
});
