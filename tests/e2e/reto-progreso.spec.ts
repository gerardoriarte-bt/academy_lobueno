import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { entrarComo, nuevoParticipante, pasosDe, sembrarAvance, SUPERADMIN } from "./helpers";

const R1 = "prompts-que-sirven";
const R2 = "tu-primer-bot";

async function sinViolaciones(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

test("I4 · el reto 2 bloqueado no se abre por URL ni por API (403) y la página no muestra sus pasos", async ({ page, context }) => {
  await nuevoParticipante(context);
  await page.goto(`/reto/${R2}`);
  await expect(page.getByRole("heading", { level: 1, name: "Tu primer bot" })).toBeVisible();
  await expect(page.getByText("Este reto todavía está bloqueado")).toBeVisible();
  await expect(page.getByText("Termina el reto 1 para abrirlo.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Marcar como hecho" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Paso 1 de/ })).toHaveCount(0);
  await sinViolaciones(page);

  const [primerPaso] = pasosDe(R2);
  const put = await context.request.put(`/api/retos/${R2}/pasos/${primerPaso}`, {
    data: { hecho: true, intento: crypto.randomUUID() },
  });
  expect(put.status()).toBe(403);
  const post = await context.request.post(`/api/retos/${R2}/entrega`, {
    data: { contenido: "x", intento: crypto.randomUUID() },
  });
  expect(post.status()).toBe(403);

  await page.goto("/catalogo");
  await expect(page.getByText("Se abre al terminar").first()).toBeVisible();
});

test("idea_clave · «La idea detrás» aparece antes de los pasos solo en el reto que tiene el campo", async ({ page, context }) => {
  const email = await nuevoParticipante(context);
  await page.goto(`/reto/${R1}`);
  const idea = page.getByRole("region", { name: "La idea detrás" });
  await expect(idea).toBeVisible();
  await expect(idea).toContainText("La IA no adivina lo que no le dices");
  await sinViolaciones(page);

  // R2 (sin idea_clave) abierto: el recuadro no aparece, pero la página del reto sí se ve con sus pasos.
  await sembrarAvance(email, { pasos: { [R1]: pasosDe(R1) }, entregas: [R1] });
  await page.goto(`/reto/${R2}`);
  await expect(page.getByRole("button", { name: /Paso 1 de/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "La idea detrás" })).toHaveCount(0);
});

test("la demo de punta a punta: reto 1 → marcar pasos → enviar → reto 2 abierto → Ger lo ve en Personas", async ({
  page,
  browser,
  context,
}) => {
  const email = await nuevoParticipante(context, "demo");
  const pasos1 = pasosDe(R1);

  await page.goto("/catalogo");
  await expect(page.getByRole("heading", { name: "Prompts que sirven" })).toBeVisible();
  await page.getByRole("link", { name: /Empezar/ }).first().click();
  await expect(page).toHaveURL(new RegExp(`/reto/${R1}$`));

  // Marcar los 14 pasos: cada clic se guarda en el servidor y se abre el siguiente.
  for (let i = 0; i < pasos1.length; i++) {
    await page.getByRole("button", { name: "Marcar como hecho" }).click();
    await expect(page.getByRole("progressbar", { name: /Avance de/ })).toHaveAttribute("aria-valuenow", String(i + 1));
  }

  // El avance sobrevive a recargar: está en la base, no en el navegador.
  await page.reload();
  await expect(page.getByRole("progressbar", { name: /Avance de/ })).toHaveAttribute("aria-valuenow", String(pasos1.length));

  // Entrega de texto: abre el reto 2.
  await page.getByLabel("Tu respuesta").fill("Actúa como jefa de marketing y resume este brief en 5 líneas. Porque define rol y formato.");
  await page.getByRole("button", { name: "Enviar entrega" }).click();
  await expect(page.getByText("Entrega enviada")).toBeVisible();
  await sinViolaciones(page);
  await page.getByRole("link", { name: "Ir al reto 2" }).click();
  await expect(page).toHaveURL(new RegExp(`/reto/${R2}$`));
  await expect(page.getByRole("heading", { level: 1, name: "Tu primer bot" })).toBeVisible();
  await expect(page.getByText("Este reto todavía está bloqueado")).toHaveCount(0);

  // Y recargar la entrega ya enviada no la pide otra vez.
  await page.goto(`/reto/${R1}`);
  await expect(page.getByText("Entrega enviada")).toBeVisible();

  // Un paso del reto 2.
  await page.goto(`/reto/${R2}`);
  await page.getByRole("button", { name: "Marcar como hecho" }).click();
  await expect(page.getByRole("progressbar", { name: /Avance de/ })).toHaveAttribute("aria-valuenow", "1");

  // Ger lo ve en Personas: reto 2, paso 2.
  const adminCtx = await browser.newContext();
  try {
    await entrarComo(adminCtx, SUPERADMIN);
    const admin = await adminCtx.newPage();
    await admin.goto("/admin/personas");
    const fila = admin.getByRole("row").filter({ hasText: email });
    await expect(fila).toContainText("2 · Tu primer bot");
    await expect(fila).toContainText(/Paso 2 de \d+/);
    await expect(fila).toContainText("Hoy");
    await sinViolaciones(admin);
  } finally {
    await adminCtx.close();
  }
});

test("I21 · «Me trabé» pide el motivo, avisa a soporte y aparece en Personas con persona, reto, paso y motivo", async ({
  page,
  browser,
  context,
}) => {
  const email = await nuevoParticipante(context, "trabe");
  await page.goto(`/reto/${R1}`);
  const primerPaso = page.getByRole("button", { name: /Paso 1 de/ });
  await expect(primerPaso).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: "Me trabé" }).first().click();
  const enviar = page.getByRole("button", { name: "Avisar a soporte" });
  await expect(enviar).toBeDisabled();
  await page.getByLabel("Me aparece un error").check();
  await page.getByLabel("Cuéntanos más (opcional)").fill("No carga la página");
  await sinViolaciones(page);
  await enviar.click();
  await expect(page.getByText("Les avisamos a Gerardo Riarte y Mauricio Pardo que te trabaste en este paso.")).toBeVisible();

  const adminCtx = await browser.newContext();
  try {
    await entrarComo(adminCtx, SUPERADMIN);
    const admin = await adminCtx.newPage();
    await admin.goto("/admin/personas");
    const fila = admin.getByRole("row").filter({ hasText: email });
    await expect(fila).toContainText("Me aparece un error");
    const tarjeta = admin.getByRole("listitem").filter({ hasText: "No carga la página" }).filter({ hasText: email.split("@")[0] });
    await expect(tarjeta).toContainText("Reto 1 · Prompts que sirven");
    await expect(tarjeta).toContainText("Me aparece un error");
    await expect(tarjeta).toContainText("(hora de Bogotá)");
  } finally {
    await adminCtx.close();
  }
});

test("I7 · Ger desbloquea el reto 2 desde Personas y la persona lo abre", async ({ page, browser, context }) => {
  const email = await nuevoParticipante(context, "desbloqueo");
  await page.goto(`/reto/${R2}`);
  await expect(page.getByText("Este reto todavía está bloqueado")).toBeVisible();

  const adminCtx = await browser.newContext();
  try {
    await entrarComo(adminCtx, SUPERADMIN);
    const admin = await adminCtx.newPage();
    await admin.goto("/admin/personas");
    const fila = admin.getByRole("row").filter({ hasText: email });
    await fila.getByLabel(/Desbloquear un reto para/).selectOption({ label: "2 · Tu primer bot" });
    await fila.getByRole("button", { name: "Desbloquear" }).click();
    await expect(fila.getByText("Reto desbloqueado. Queda registrado.")).toBeVisible();
  } finally {
    await adminCtx.close();
  }

  await page.goto(`/reto/${R2}`);
  await expect(page.getByRole("button", { name: /Paso 1 de/ })).toBeVisible();
  await expect(page.getByText("Este reto todavía está bloqueado")).toHaveCount(0);
});

test("a 375 px un prompt largo para copiar se parte en líneas y la página no se desplaza de lado", async ({ page, context }) => {
  await nuevoParticipante(context, "desborde");
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(`/reto/${R1}`);
  await page.getByRole("button", { name: /Paso 2 de/ }).click();
  const bloque = page.locator("pre").filter({ hasText: "Eres un ejecutivo de cuentas" });
  await expect(bloque).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  const caja = await bloque.boundingBox();
  expect(caja!.x + caja!.width).toBeLessThanOrEqual(375);
});

test("I16 · el flujo del reto se completa con teclado a 375 px: marcar el último paso y entregar", async ({ page, context }) => {
  const email = await nuevoParticipante(context, "teclado");
  await sembrarAvance(email, { pasos: { [R1]: pasosDe(R1).slice(0, -1) } });
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(`/reto/${R1}`);
  await page.getByRole("button", { name: "Marcar como hecho" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("progressbar", { name: /Avance de/ })).toHaveAttribute("aria-valuenow", String(pasosDe(R1).length));
  const caja = page.getByLabel("Tu respuesta");
  await caja.focus();
  await page.keyboard.type("Mi prompt, porque pide un formato");
  await page.getByRole("button", { name: "Enviar entrega" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Entrega enviada")).toBeVisible();
  const desborda = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(desborda).toBe(false);
});
