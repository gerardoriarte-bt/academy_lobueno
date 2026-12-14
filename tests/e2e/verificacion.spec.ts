import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { conBase, entrarComo, nuevoParticipante, SUPERADMIN } from "./helpers";

const SLUG = "verifica-en-plataforma"; // fixture `pendiente`, con 2 «Qué verificar»
const TITULO = "Verifica en plataforma";

async function sinViolaciones(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

const limpiar = () => conBase((sql) => sql`delete from verificaciones_retos where reto_slug = ${SLUG}`);
test.beforeEach(limpiar);
test.afterEach(limpiar);

test("D18 · el superadmin revisa los puntos, verifica y un participante ve el reto abierto; quitar lo vuelve a cerrar (con axe)", async ({
  page,
  browser,
  context,
}) => {
  test.setTimeout(120_000);
  context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});

  // La persona ve el reto cerrado.
  const persona = await browser.newContext();
  await nuevoParticipante(persona, "verif");
  const suya = await persona.newPage();
  await suya.goto(`/reto/${SLUG}`);
  await expect(suya.getByText("Este reto todavía no está listo")).toBeVisible();

  // Ger revisa cada punto.
  await entrarComo(context, SUPERADMIN);
  await page.goto("/admin/retos");
  await page.waitForLoadState("networkidle");
  const fila = page.locator("ul.divide-y > li").filter({ hasText: TITULO });
  await expect(fila.getByText(/Pendiente/)).toBeVisible();
  await fila.getByText("Verificar este reto · 2 puntos").click();
  await expect(fila.getByText("0 de 2 revisados · 0 con problema")).toBeVisible();

  const punto = (n: number) => fila.locator("form").nth(n);
  await punto(0).getByLabel("Funciona").check();
  await punto(0).getByRole("button", { name: "Guardar este punto" }).click();
  await expect(punto(0).getByText("Guardado.")).toBeVisible();
  await punto(1).getByLabel("Hay un problema").check();
  await punto(1).getByLabel("Nota (opcional)").fill("Tarda más de un minuto");
  await punto(1).getByRole("button", { name: "Guardar este punto" }).click();
  await expect(punto(1).getByText("Guardado.")).toBeVisible();

  // Lo guardado sobrevive a recargar.
  await page.reload();
  const fila2 = page.locator("ul.divide-y > li").filter({ hasText: TITULO });
  await fila2.getByText("Verificar este reto · 2 puntos").click();
  await expect(fila2.getByText("2 de 2 revisados · 1 con problema")).toBeVisible();
  await expect(fila2.getByLabel("Nota (opcional)").nth(1)).toHaveValue("Tarda más de un minuto");

  // Axe con la revisión abierta, en pantalla ancha y angosta.
  for (const ancho of [1280, 375]) {
    await page.setViewportSize({ width: ancho, height: 900 });
    await sinViolaciones(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  // «Copiar para Claude»
  await fila2.getByRole("button", { name: "Copiar para Claude" }).click();
  await expect(fila2.getByText(/Copiado\./)).toBeVisible();

  // Confirmación en la página, con el número de puntos con problema.
  await fila2.getByLabel("Nota general (opcional)").fill("Listo para el grupo");
  await fila2.getByRole("button", { name: "Marcar como verificado" }).click();
  await expect(fila2.getByText(/1 punto tiene un problema marcado/)).toBeVisible();
  await sinViolaciones(page);
  await fila2.getByRole("button", { name: "Sí, publicar ahora" }).click();
  await expect(fila2.getByText(/Verificado en la plataforma el \d{4}-\d{2}-\d{2}/)).toBeVisible();
  await expect(fila2.getByRole("button", { name: "Quitar verificación" })).toBeVisible();

  // La persona lo ve abierto, sin que nadie reinicie nada.
  await suya.reload();
  await expect(suya.getByText("Este reto todavía no está listo")).toHaveCount(0);
  await expect(suya.getByRole("heading", { level: 1, name: TITULO })).toBeVisible();
  await expect(suya.getByText("Duplica la plantilla del formulario")).toBeVisible();

  // «Copiar para Claude» ya trae la fecha y la nota general.
  await fila2.getByRole("button", { name: "Copiar para Claude" }).click();
  const copiado = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null);
  if (copiado !== null) {
    expect(copiado).toContain("Nota general: Listo para el grupo");
    expect(copiado).toMatch(/Verificado en la plataforma el \d{4}-\d{2}-\d{2}/);
    expect(copiado).toContain("[HAY UN PROBLEMA]");
  }

  // Quitar verificación: vuelve a «Próximamente».
  await fila2.getByRole("button", { name: "Quitar verificación" }).click();
  await expect(fila2.getByText(/Pendiente/)).toBeVisible();
  await suya.reload();
  await expect(suya.getByText("Este reto todavía no está listo")).toBeVisible();
  await persona.close();
});
