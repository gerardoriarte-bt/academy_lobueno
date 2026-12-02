import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { emailUnico, entrarComo, invitarEnBase, nuevoParticipante, pasosDe, sembrarAvance, SUPERADMIN } from "./helpers";

/** /mapa (participante) y /admin/plan (superadmin): axe, 375 px sin scroll horizontal y los gates en el servidor. */

const ANCHOS = [375, 1280];

async function sinViolaciones(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(graves.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}
const desborda = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

test.describe("/mapa", () => {
  test.beforeEach(async ({ context }) => {
    const email = await nuevoParticipante(context);
    await sembrarAvance(email, {
      entregas: ["prompts-que-sirven"],
      pasos: { "tu-primer-bot": pasosDe("tu-primer-bot").slice(0, 2) },
    });
  });

  for (const ancho of ANCHOS) {
    test(`axe + sin scroll horizontal · ${ancho}px`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: 800 });
      await page.goto("/mapa");
      expect(new URL(page.url()).pathname).toBe("/mapa");
      await expect(page.getByRole("heading", { level: 1, name: "Mapa de aprendizaje" })).toBeVisible();
      await sinViolaciones(page);
      expect(await desborda(page)).toBe(false);
    });
  }

  test("muestra los 3 niveles, las habilidades en orden y el estado de la persona con texto", async ({ page }) => {
    await page.goto("/mapa");
    for (const t of ["Usas la IA con criterio", "Conectas piezas sin código", "Construyes e integras"]) {
      await expect(page.getByRole("heading", { level: 3, name: t })).toBeVisible();
    }
    const habilidades = page.getByRole("region", { name: "Lo que vas construyendo, en orden" }).getByRole("listitem");
    await expect(habilidades.first()).toContainText("Pedir bien");
    await expect(habilidades.last()).toContainText("Diseñar agentes");
    // el tronco: completado, en curso (avance real) y próximamente, siempre con texto
    const tronco = page.getByRole("region", { name: "Tu punto de partida: el tronco común" });
    await expect(tronco.getByText("Completado")).toBeVisible();
    await expect(tronco.getByText("En curso")).toBeVisible();
    await expect(tronco.getByText("Próximamente").first()).toBeVisible();
  });

  test("un solo reto lleva aria-current y enlaza; un reto próximamente no es un enlace", async ({ page }) => {
    await page.goto("/mapa");
    await expect(page.locator("[aria-current='step']")).toHaveCount(1);
    await expect(page.locator("[aria-current='step']")).toContainText("Tu primer bot");
    await expect(page.locator("[aria-current='step']").getByRole("link")).toHaveAttribute("href", "/reto/tu-primer-bot");
    await expect(page.getByRole("link", { name: /Automatiza un mail/ })).toHaveCount(0);
    await expect(page.getByText("Automatiza un mail")).toBeVisible();
  });

  test("no se muestran las rutas planeadas de plan.yml, solo las que tienen retos", async ({ page }) => {
    await page.goto("/mapa");
    await expect(page.getByText("Ruta planeada de prueba")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 3, name: "Ruta de prueba" })).toBeVisible();
    await expect(page.getByText("Idea de prueba para la ruta demo")).toHaveCount(0);
  });

  test("«Para tu área» destaca la ruta recomendada, sin ocultar nada, y el menú trae «Mapa»", async ({ page }) => {
    await page.goto("/mapa");
    // la persona sembrada es de marketing y la ruta demo se recomienda para legal: no hay destacada, pero sí visible
    await expect(page.getByRole("heading", { level: 3, name: "Ruta de prueba" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Mapa" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("el inicio enlaza al mapa", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Ver el mapa de aprendizaje" }).click();
    await expect(page).toHaveURL(/\/mapa$/);
  });
});

test("/mapa exige la nivelación en el servidor (redirect 307) y sesión", async ({ context }) => {
  const email = emailUnico("mapa-niv");
  await invitarEnBase(email);
  await entrarComo(context, email, { nivelar: "0" });
  const r = await context.request.get("/mapa", { maxRedirects: 0 });
  expect(r.status()).toBe(307);
  expect(new URL(r.headers()["location"], "http://x").pathname).toBe("/nivelacion");
  await context.clearCookies();
  const sin = await context.request.get("/mapa", { maxRedirects: 0 });
  expect(sin.status()).toBeGreaterThanOrEqual(300);
  expect(new URL(sin.headers()["location"], "http://x").pathname).not.toBe("/mapa");
});

test("D7 · el superadmin ve el mapa y abre cualquier reto, también los próximamente", async ({ context, page }) => {
  await entrarComo(context, SUPERADMIN, { nivelar: "0" });
  await page.goto("/mapa");
  await expect(page.getByText("Vista de superadmin")).toBeVisible();
  await expect(page.getByRole("link", { name: /Automatiza un mail/ })).toBeVisible();
});

test.describe("/admin/plan", () => {
  test.beforeEach(async ({ context }) => {
    await entrarComo(context, SUPERADMIN);
  });

  for (const ancho of ANCHOS) {
    test(`axe + sin scroll horizontal · ${ancho}px`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: 800 });
      await page.goto("/admin/plan");
      expect(new URL(page.url()).pathname).toBe("/admin/plan");
      await expect(page.getByRole("heading", { level: 1, name: "Plan de contenido" })).toBeVisible();
      await sinViolaciones(page);
      expect(await desborda(page)).toBe(false);
    });
  }

  test("resumen con números en texto, matriz con huecos e ideas, cobertura y checklist", async ({ page }) => {
    await page.goto("/admin/plan");
    await expect(page.getByText(/\d+ de \d+ verificados \(\d+ %\)/)).toBeVisible();
    const matriz = page.getByRole("region", { name: "Ruta por nivel" });
    // la ruta demo (fixture): n2 con idea y sin reto real = hueco; n3 con reto verificado enlaza al reto
    await expect(matriz.getByRole("link", { name: /Reto con caminos/ })).toHaveAttribute("href", /\/reto\//);
    await expect(matriz.getByText("Idea de prueba para la ruta demo")).toBeVisible();
    await expect(matriz.getByText("Hueco").first()).toBeVisible();
    await expect(matriz.getByText("Reto en escritura de la ruta planeada")).toBeVisible();
    await expect(matriz.getByText("En escritura").first()).toBeVisible();
    const cobertura = page.getByRole("region", { name: "Cobertura por área" });
    await expect(cobertura.getByText("Sin ruta propia").first()).toBeVisible();
    const pasos = page.getByRole("region", { name: "Próximos pasos" });
    await expect(pasos.getByRole("listitem").first()).toContainText("Reto en escritura de la ruta planeada");
    await expect(page.getByText("pásasela a Claude")).toBeVisible();
  });

  test("un participante recibe 403 en el servidor y el superadmin ve «Plan» en el menú", async ({ context, page }) => {
    await page.goto("/admin/plan");
    await expect(page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Plan" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await context.clearCookies();
    await nuevoParticipante(context);
    expect((await page.goto("/admin/plan"))?.status()).toBe(403);
  });
});
