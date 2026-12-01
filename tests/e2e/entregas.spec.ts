import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { pngConMetadatos } from "../helpers/imagenes";
import { conBase, entrarComo, nuevoParticipante, pasosDe, sembrarAvance, SUPERADMIN } from "./helpers";

const R1 = "prompts-que-sirven";
const R2 = "tu-primer-bot";

async function sinViolaciones(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

const png = () => ({ name: "captura.png", mimeType: "image/png", buffer: Buffer.from(pngConMetadatos()) });

/** Persona nueva con el reto 1 entregado (el 2, de captura, queda abierto). */
async function personaEnReto2(context: Parameters<typeof nuevoParticipante>[0]) {
  const email = await nuevoParticipante(context, "ent");
  await sembrarAvance(email, { pasos: { [R1]: pasosDe(R1) }, entregas: [R1] });
  return email;
}

test("S4 · captura → Ger pide un ajuste → reenvío → Ger aprueba, de punta a punta (con axe en cada pantalla)", async ({
  page,
  browser,
  context,
}) => {
  test.setTimeout(90_000); // dos personas, tres cargas de imagen y axe en cada pantalla
  const email = await personaEnReto2(context);
  const prefijo = email.split("@")[0];

  // 1. La persona sube su captura.
  await page.goto(`/reto/${R2}`);
  await expect(page.getByRole("heading", { level: 1, name: "Tu primer bot" })).toBeVisible();
  await page.waitForLoadState("networkidle"); // hidratada: si no, el onChange del archivo se pierde
  await page.getByLabel(/Tu captura/).setInputFiles(png());
  await expect(page.getByRole("button", { name: "Enviar entrega" })).toBeEnabled();
  await sinViolaciones(page);
  await page.getByRole("button", { name: "Enviar entrega" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Entrega enviada" })).toBeVisible();
  const imagen = page.getByRole("img", { name: /Captura entregada/ });
  await expect(imagen).toBeVisible();
  await expect.poll(() => imagen.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(1); // la URL firmada sirvió la imagen
  await sinViolaciones(page);

  // 2. Ger la ve en su cola y pide un ajuste con comentario.
  const gerCtx = await browser.newContext();
  const ger = await gerCtx.newPage();
  await entrarComo(gerCtx, SUPERADMIN);
  await ger.goto("/admin/entregas");
  await expect(ger.getByRole("heading", { level: 1, name: "Entregas" })).toBeVisible();
  // La persona tiene dos entregas pendientes (la del reto 1 sembrada y la captura): se elige la captura.
  const item = ger
    .getByRole("listitem")
    .filter({ has: ger.getByRole("heading", { name: prefijo }) })
    .filter({ has: ger.getByRole("img", { name: /Captura entregada/ }) });
  await expect(item.getByRole("img", { name: /Captura entregada/ })).toBeVisible();
  await sinViolaciones(ger);
  await expect(item.getByRole("button", { name: /Pedir ajuste/ })).toBeDisabled(); // sin comentario no se puede
  await item.getByLabel(/Comentario para/).fill("Falta que se vean las tres respuestas");
  await item.getByRole("button", { name: /Pedir ajuste/ }).click();
  await expect(ger.getByRole("listitem").filter({ hasText: prefijo }).filter({ hasText: "Ajuste pedido" })).toBeVisible();

  // 3. La persona ve el estado y el comentario de Ger, y puede reenviar. El reto 2 sigue abierto.
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("status").filter({ hasText: "Ger pidió un ajuste" })).toBeVisible();
  await expect(page.getByText("Falta que se vean las tres respuestas")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Tu primer bot" })).toBeVisible();
  await sinViolaciones(page);
  await page.getByLabel(/Tu captura/).setInputFiles(png());
  await page.getByRole("button", { name: "Enviar entrega ajustada" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Entrega enviada" })).toBeVisible();
  await expect(page.getByText("Falta que se vean las tres respuestas")).toHaveCount(0); // el comentario era de la entrega anterior

  // 4. Ger ve el reenvío con lo que había pedido y lo aprueba. La primera entrega no se toca.
  await ger.reload();
  const reenvio = ger.getByRole("listitem").filter({ has: ger.getByRole("heading", { name: prefijo }) }).filter({ hasText: "Reenvío tras un ajuste" });
  await expect(reenvio.getByText("Falta que se vean las tres respuestas")).toBeVisible();
  await sinViolaciones(ger);
  await reenvio.getByRole("button", { name: /Aprobar/ }).click();
  await expect(reenvio).toHaveCount(0); // salió de «Por revisar»: la acción terminó en el servidor
  await ger.reload();
  const revisadas = ger.getByRole("region", { name: "Revisadas hace poco" });
  await expect(revisadas.getByRole("listitem").filter({ hasText: prefijo }).filter({ hasText: "Aprobada" })).toBeVisible();
  await expect(revisadas.getByRole("listitem").filter({ hasText: prefijo }).filter({ hasText: "Ajuste pedido" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("status").filter({ hasText: "Entrega aprobada" })).toBeVisible();
  await sinViolaciones(page);

  const filas = await conBase((sql) => sql`select estado, comentario, entrega_anterior_id from entregas e join users u on u.id = e.user_id where u.email = ${email} and e.reto_slug = ${R2} order by e.creada_en`);
  expect(filas.map((f) => f.estado)).toEqual(["ajuste_pedido", "aprobada"]);
  expect(filas[0].comentario).toBe("Falta que se vean las tres respuestas");
  await gerCtx.close();
});

test("I19 · la interfaz rechaza con un mensaje claro lo que no es una captura válida", async ({ page, context }) => {
  const email = await personaEnReto2(context);
  await page.goto(`/reto/${R2}`);
  await page.waitForLoadState("networkidle");
  const campo = page.getByLabel(/Tu captura/);
  const aviso = page.getByRole("region", { name: "Entrega" }).getByRole("alert");

  await campo.setInputFiles({ name: "captura.png", mimeType: "image/png", buffer: Buffer.from("<html><script>alert(1)</script></html>") });
  await page.getByRole("button", { name: "Enviar entrega" }).click();
  await expect(aviso).toContainText("Solo podemos recibir capturas en formato PNG, JPG o WebP");

  await campo.setInputFiles({ name: "enorme.png", mimeType: "image/png", buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
  await expect(aviso).toContainText("pesa más de 5 MB");
  await expect(page.getByRole("button", { name: "Enviar entrega" })).toBeDisabled();

  const guardadas = await conBase((sql) => sql`select count(*)::int as n from entregas e join users u on u.id = e.user_id where u.email = ${email} and e.reto_slug = ${R2}`);
  expect(guardadas[0].n).toBe(0);
});

test("I19 · el texto de una entrega se muestra escapado (no se interpreta como HTML)", async ({ page, context }) => {
  await nuevoParticipante(context, "esc");
  await page.goto(`/reto/${R1}`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Tu respuesta").fill('<b>hola</b> <img src=x onerror="window.__xss=1">');
  await page.getByRole("button", { name: "Enviar entrega" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Entrega enviada" })).toBeVisible();
  await expect(page.getByText('<b>hola</b> <img src=x onerror="window.__xss=1">')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  expect(await page.locator("section[aria-labelledby='entrega-titulo'] b").count()).toBe(0);
});

test("I3 · otra persona no lee la entrega ni la captura de alguien más (404); Ger sí; la URL firmada vence rápido", async ({
  browser,
  context,
}) => {
  const email = await personaEnReto2(context);
  const subida = await context.request.post(`/api/retos/${R2}/entrega`, {
    multipart: { archivo: { name: "c.png", mimeType: "image/png", buffer: Buffer.from(pngConMetadatos()) }, intento: crypto.randomUUID() },
  });
  expect(subida.status()).toBe(201);
  const [{ id }] = await conBase((sql) => sql`select e.id from entregas e join users u on u.id = e.user_id where u.email = ${email} and e.reto_slug = ${R2}`);

  const duenoMeta = await context.request.get(`/api/entregas/${id}`);
  expect(duenoMeta.status()).toBe(200);
  const redir = await context.request.get(`/api/entregas/${id}/archivo`, { maxRedirects: 0 });
  expect(redir.status()).toBe(307);
  expect(redir.headers()["location"]).toContain("X-Amz-Expires=60");

  const otraCtx = await browser.newContext();
  await nuevoParticipante(otraCtx, "otra");
  expect((await otraCtx.request.get(`/api/entregas/${id}`)).status()).toBe(404);
  const ajena = await otraCtx.request.get(`/api/entregas/${id}/archivo`, { maxRedirects: 0 });
  expect(ajena.status()).toBe(404);
  expect(ajena.headers()["location"]).toBeUndefined();
  await otraCtx.close();

  const sinSesion = await browser.newContext();
  expect((await sinSesion.request.get(`/api/entregas/${id}/archivo`, { maxRedirects: 0 })).status()).toBe(401);
  await sinSesion.close();

  const gerCtx = await browser.newContext();
  await entrarComo(gerCtx, SUPERADMIN);
  expect((await gerCtx.request.get(`/api/entregas/${id}/archivo`, { maxRedirects: 0 })).status()).toBe(307);
  await gerCtx.close();
});
