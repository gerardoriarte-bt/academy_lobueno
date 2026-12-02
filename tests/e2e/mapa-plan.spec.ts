import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { entrarComo, nuevoParticipante, pasosDe, sembrarAvance, SUPERADMIN } from "./helpers";

/** Mapa animado del inicio (participante) y /admin/plan (superadmin): axe, 375 px sin scroll horizontal y los gates en el servidor. */

const ANCHOS = [375, 1280];

async function sinViolaciones(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(graves.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}
const desborda = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

test.describe("inicio · mapa animado «Cómo aprovechar la academia»", () => {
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
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 2, name: "Tres pasos, a tu ritmo" })).toBeVisible();
      await page.getByRole("heading", { level: 2, name: "Tres pasos, a tu ritmo" }).scrollIntoViewIfNeeded();
      await page.waitForTimeout(2000); // termina la animación (solo decorativa)
      await sinViolaciones(page);
      expect(await desborda(page)).toBe(false);
    });
  }

  test("los 3 pasos, los 3 niveles y el estado de la persona con texto", async ({ page }) => {
    await page.goto("/");
    const mapa = page.getByRole("region", { name: "Tres pasos, a tu ritmo" });
    for (const t of ["Paso 1: Haz el tronco común", "Paso 2: Elige tu ruta", "Paso 3: Sube de nivel"]) {
      await expect(mapa.getByRole("heading", { level: 3, name: t })).toBeVisible();
    }
    for (const t of ["Usas la IA con criterio", "Conectas piezas sin código", "Construyes e integras"]) {
      await expect(mapa.getByText(t)).toBeVisible();
    }
    await expect(mapa.getByText("Completado")).toBeVisible();
    await expect(mapa.getByText("En curso")).toBeVisible();
  });

  test("un solo reto lleva aria-current y enlaza; un reto próximamente no es un enlace", async ({ page }) => {
    await page.goto("/");
    const mapa = page.getByRole("region", { name: "Tres pasos, a tu ritmo" });
    await expect(mapa.locator("[aria-current='step']")).toHaveCount(1);
    await expect(mapa.locator("[aria-current='step']")).toContainText("Tu primer bot");
    await expect(mapa.locator("[aria-current='step']").getByRole("link")).toHaveAttribute("href", "/reto/tu-primer-bot");
    await expect(mapa.getByRole("link", { name: /Automatiza un mail/ })).toHaveCount(0);
  });

  test("solo muestra rutas con retos (no las planeadas de plan.yml)", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Ruta planeada de prueba")).toHaveCount(0);
    await expect(page.getByText("Ruta de prueba")).toBeVisible();
  });

  test("ya no existe la página /mapa", async ({ page }) => {
    const r = await page.goto("/mapa");
    expect(r?.status()).toBe(404);
  });
});

test("el superadmin ve «Admin» en el menú del participante; un participante no", async ({ context, page }) => {
  await entrarComo(context, SUPERADMIN, { nivelar: "0" });
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Admin" })).toHaveAttribute(
    "href",
    "/admin/personas",
  );
  await context.clearCookies();
  await nuevoParticipante(context);
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Admin" })).toHaveCount(0);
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
