import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { conBase, emailUnico, entrarComo, invitarEnBase, nuevoParticipante, SUPERADMIN } from "./helpers";

// D19 / I32–I35: menú sin «Nivelación», campana y Admin · Avisos. Los avisos de esta spec llevan un sufijo único
// y se buscan por título: otras specs pueden crear avisos automáticos en paralelo, así que no se cuentan exactos aquí
// (los conteos exactos viven en tests/integration/avisos.test.ts).
test.describe.configure({ mode: "serial" });

async function sinViolaciones(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

const RESPUESTAS = (area: string) => ({
  E1: area, EMPRESA: "buentipo", E2: "no", E3: "dias-0",
  E4: { gemini: "no", chatgpt: "no", claude: "no", copilot: "no", otra: "no" },
  E6: [], E7: "no-uso", E8: "tal-cual", E9: "envio", E10: "pego-empresa", E11: "no", E12: "nada",
  E13: "no-se-habla", E14: "no-se-empezar", E15: "30min", E17: "no",
});

/** Persona con sesión y toma 1 sembrada en un área distinta de marketing. */
async function participanteDeArea(context: BrowserContext, area: string) {
  const email = emailUnico(`av-${area}`);
  await invitarEnBase(email);
  await entrarComo(context, email, { nivelar: "0" });
  await conBase(async (sql) => {
    await sql`insert into nivelacion_tomas (user_id, toma, respuestas, cuestionario_version, scoring_version, nivel, uso, criterio, area)
      select id, 1, ${sql.json(RESPUESTAS(area))}, '3', '2', 1, 0, 0, ${area} from users where email = ${email}`;
  });
  return email;
}

async function publicarAviso(page: Page, titulo: string, destino: string, reto = "") {
  await page.goto("/admin/avisos");
  await page.getByLabel("Título").fill(titulo);
  await page.getByLabel("Texto", { exact: true }).fill(`Texto de ${titulo}`);
  if (reto) await page.getByLabel("Enlace a un reto (opcional)").selectOption(reto);
  await page.getByLabel("Para quién es").selectOption(destino);
  await page.getByRole("button", { name: "Publicar aviso" }).click();
  await expect(page.getByText("Listo: el aviso ya le aparece a quien corresponde.")).toBeVisible();
}

test("I35 · el menú no tiene «Nivelación» (participante ni superadmin) y quien no tiene la toma 1 llega solo a la encuesta", async ({ page, browser, context }) => {
  await nuevoParticipante(context, "menu");
  await page.goto("/");
  const menu = page.getByRole("navigation", { name: "Principal" });
  await expect(menu.getByRole("link", { name: "Inicio" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Catálogo" })).toBeVisible();
  await expect(menu.getByRole("link", { name: /nivelaci/i })).toHaveCount(0);

  const sup = await browser.newContext();
  await entrarComo(sup, SUPERADMIN);
  const p2 = await sup.newPage();
  await p2.goto("/");
  await expect(p2.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: /nivelaci/i })).toHaveCount(0);

  // Sin toma 1: entra y la encuesta aparece sola, sin pasar por el menú.
  const nuevo = await browser.newContext();
  const email = emailUnico("sin-toma");
  await invitarEnBase(email);
  await entrarComo(nuevo, email, { nivelar: "0" });
  const p3 = await nuevo.newPage();
  await p3.goto("/catalogo");
  await expect(p3).toHaveURL(/\/nivelacion$/);
  await expect(p3.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(p3.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: /nivelaci/i })).toHaveCount(0);
  // Y sin toma 1 la campana no muestra avisos.
  await expect(p3.getByRole("button", { name: /^Notificaciones, \d+ sin leer$/ })).toHaveCount(0);
});

test("D19 · el superadmin publica avisos (con axe), la campana los muestra a quien corresponde y se leen una vez", async ({ page, browser, context }) => {
  test.setTimeout(180_000);
  const sufijo = Date.now().toString(36);
  const paraTodos = `Aviso para todos ${sufijo}`;
  const paraLegal = `Aviso solo legal ${sufijo}`;
  const paraArchivar = `Aviso que se archiva ${sufijo}`;

  await entrarComo(context, SUPERADMIN);
  await page.goto("/admin/avisos");
  await expect(page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Avisos" })).toHaveAttribute("aria-current", "page");
  for (const ancho of [1280, 375]) {
    await page.setViewportSize({ width: ancho, height: 900 });
    await sinViolaciones(page);
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  await publicarAviso(page, paraTodos, "todos", "prompts-que-sirven");
  await publicarAviso(page, paraLegal, "legal");
  await publicarAviso(page, paraArchivar, "todos");
  const fila = (titulo: string) => page.locator("ul > li").filter({ has: page.getByRole("heading", { name: titulo }) });
  await expect(fila(paraLegal)).toContainText("Para: Legal");
  await expect(fila(paraTodos).getByRole("link", { name: "Ver el reto" })).toBeVisible();
  for (const ancho of [1280, 375]) {
    await page.setViewportSize({ width: ancho, height: 900 });
    await sinViolaciones(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  // Una persona de legal ve los dos; una de marketing, solo el de todos.
  const ctxLegal = await browser.newContext();
  await participanteDeArea(ctxLegal, "legal");
  const legal = await ctxLegal.newPage();
  await legal.goto("/");
  const campana = legal.getByRole("button", { name: /^Notificaciones, \d+ sin leer$/ });
  await expect(campana).toBeVisible();
  await expect(campana).toHaveAttribute("aria-expanded", "false");
  await campana.click();
  const panel = legal.getByRole("region", { name: "Lista de notificaciones" });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("heading", { name: new RegExp(paraTodos) })).toBeVisible();
  await expect(panel.getByRole("heading", { name: new RegExp(paraLegal) })).toBeVisible();
  await expect(panel.getByRole("heading", { name: new RegExp(paraArchivar) })).toBeVisible();
  await expect(panel.getByRole("link", { name: /Ver el reto.*Aviso para todos/ })).toHaveAttribute("href", "/reto/prompts-que-sirven");
  // Al abrir se marcaron como leídos: el nombre del botón ya no trae contador.
  await expect(legal.getByRole("button", { name: "Notificaciones", exact: true })).toBeVisible();
  for (const ancho of [1280, 375]) {
    await legal.setViewportSize({ width: ancho, height: 800 });
    await sinViolaciones(legal);
  }
  await legal.setViewportSize({ width: 1280, height: 800 });
  // Escape cierra y devuelve el foco al botón.
  await legal.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(legal.getByRole("button", { name: "Notificaciones", exact: true })).toBeFocused();
  // Recargar: sigue leído (lo guardó el servidor).
  await legal.reload();
  await expect(legal.getByRole("button", { name: "Notificaciones", exact: true })).toBeVisible();

  const ctxMkt = await browser.newContext();
  await participanteDeArea(ctxMkt, "marketing");
  const mkt = await ctxMkt.newPage();
  await mkt.goto("/");
  await mkt.getByRole("button", { name: /^Notificaciones/ }).click();
  const panelM = mkt.getByRole("region", { name: "Lista de notificaciones" });
  await expect(panelM.getByRole("heading", { name: new RegExp(paraTodos) })).toBeVisible();
  await expect(panelM.getByRole("heading", { name: new RegExp(paraLegal) })).toHaveCount(0);

  // Por teclado: Enter abre, Tab llega al enlace del reto.
  await mkt.reload();
  await mkt.getByRole("button", { name: /^Notificaciones/ }).focus();
  await mkt.keyboard.press("Enter");
  await expect(panelM).toBeVisible();
  await mkt.keyboard.press("Tab");
  await expect(panelM.getByRole("link").first()).toBeFocused();

  // Archivar: deja de verse para todos.
  await fila(paraArchivar).getByRole("button", { name: /Archivar/ }).click();
  await expect(fila(paraArchivar)).toContainText("Archivado");
  const otra = await ctxLegal.newPage();
  await otra.goto("/");
  await otra.getByRole("button", { name: /^Notificaciones/ }).click();
  const panelO = otra.getByRole("region", { name: "Lista de notificaciones" });
  await expect(panelO.getByRole("heading", { name: new RegExp(paraTodos) })).toBeVisible();
  await expect(panelO.getByRole("heading", { name: new RegExp(paraArchivar) })).toHaveCount(0);
});

test("D19 · sin avisos la campana lo dice con calma (estado vacío) y un participante no entra a Admin · Avisos", async ({ page, context }) => {
  await conBase((sql) => sql`update avisos set archivado_en = now() where archivado_en is null`);
  const email = await participanteDeArea(context, "pm");
  expect(email).toBeTruthy();
  await page.goto("/");
  await page.getByRole("button", { name: "Notificaciones", exact: true }).click();
  await expect(page.getByText("Todo al día. Cuando haya algo nuevo, lo verás aquí.")).toBeVisible();
  await sinViolaciones(page);
  const r = await page.request.get("/admin/avisos", { maxRedirects: 0 });
  expect(r.status()).toBe(403);
});
