import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { conBase, emailUnico, entrarComo, invitarEnBase, nuevoParticipante, SUPERADMIN } from "./helpers";

async function sinViolaciones(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

/** Persona nueva SIN la toma 1: el estado en el que entra alguien el primer día. */
async function personaSinNivelar(context: Parameters<typeof entrarComo>[0], prefijo = "niv") {
  const email = emailUnico(prefijo);
  await invitarEnBase(email);
  await entrarComo(context, email, { nivelar: "0" });
  return email;
}

const tomasDe = (email: string) =>
  conBase(
    (sql) =>
      sql`select t.* from nivelacion_tomas t join users u on u.id = t.user_id where u.email = ${email}`,
  );

test("I18 · sin la toma 1 no se ve el inicio, el catálogo ni los retos (por URL), y la API responde 403", async ({ context, page }) => {
  await personaSinNivelar(context);
  for (const ruta of ["/", "/catalogo", "/reto/prompts-que-sirven", "/reto/tu-primer-bot"]) {
    await page.goto(ruta);
    await page.waitForURL("**/nivelacion");
    await expect(page.getByText("Pregunta 1 de 10")).toBeVisible();
  }
  // y el servidor responde con un redirect REAL (307), no solo el cliente
  for (const ruta of ["/", "/catalogo", "/reto/tu-primer-bot"]) {
    const r = await context.request.get(ruta, { maxRedirects: 0 });
    expect(r.status(), ruta).toBe(307);
    expect(new URL(r.headers()["location"], "http://x").pathname).toBe("/nivelacion");
  }
  const api = await context.request.post("/api/retos/prompts-que-sirven/eventos", {
    data: { tipo: "reto_abierto", intento: crypto.randomUUID() },
  });
  expect(api.status()).toBe(403);
  expect(await api.json()).toMatchObject({ motivo: "sin_nivelacion" });
});

test("D7 · el superadmin entra directo al inicio, al catálogo, a los retos y a /admin sin hacer la nivelación", async ({ context, page }) => {
  await entrarComo(context, SUPERADMIN, { nivelar: "0" });
  for (const ruta of ["/", "/catalogo", "/reto/tu-primer-bot", "/admin/personas"]) {
    await page.goto(ruta);
    expect(new URL(page.url()).pathname, ruta).toBe(ruta);
  }
  // y un reto bloqueado se abre para él (vista previa), con sus pasos
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/reto/tu-primer-bot");
  await expect(page.getByRole("heading", { level: 1, name: "Tu primer bot" })).toBeVisible();
  await expect(page.getByText("Este reto todavía está bloqueado")).toHaveCount(0);
});

test("la encuesta: una pregunta por pantalla, «Atrás», sin puntaje y se guarda una sola toma", async ({ context, page }) => {
  const email = await personaSinNivelar(context);
  await page.goto("/nivelacion");
  await expect(page.getByText("Pregunta 1 de 10")).toBeVisible();
  await expect(page.getByRole("button", { name: "Siguiente" })).toBeDisabled();
  for (let i = 1; i <= 10; i++) {
    await expect(page.getByText(`Pregunta ${i} de 10`)).toBeVisible();
    const radio = page.getByRole("radio").first();
    const caja = page.getByRole("checkbox").first();
    if (await radio.count()) await radio.check({ force: true });
    else if (await caja.count()) await caja.check({ force: true });
    else await page.getByLabel(/Tu respuesta/).fill("Responder correos");
    if (i === 2) {
      await page.getByRole("button", { name: "Atrás" }).click();
      await expect(page.getByText("Pregunta 1 de 10")).toBeVisible();
      await expect(page.getByRole("radio").first()).toBeChecked(); // la respuesta se conserva
      await page.getByRole("button", { name: "Siguiente" }).click();
    }
    const ultima = i === 10;
    const boton = page.getByRole("button", { name: ultima ? "Terminar" : "Siguiente" });
    if (ultima) {
      // doble clic: una sola toma
      await boton.dblclick();
    } else await boton.click();
  }
  await expect(page.getByRole("heading", { name: "Tu punto de partida" })).toBeVisible();
  await expect(page.getByText(/Nivel inicial/)).toBeVisible();
  await expect(page.getByText(/puntaje|\d+ puntos/i)).toHaveCount(0);
  await expect.poll(async () => (await tomasDe(email)).length).toBe(1);
  const [toma] = await tomasDe(email);
  expect(toma.respuestas).toMatchObject({ P1: "marketing", P10: "Responder correos" });
  expect(toma.cuestionario_version).toBe("1");
  expect(toma.scoring_version).toBe("1");

  // ya con la toma 1: se ven inicio y catálogo, y /nivelacion muestra SU resultado sin repetir la encuesta
  await page.goto("/catalogo");
  expect(new URL(page.url()).pathname).toBe("/catalogo");
  await page.goto("/nivelacion");
  await expect(page.getByText("Ya completaste tu nivelación")).toBeVisible();
  await expect(page.getByText("Pregunta 1 de 10")).toHaveCount(0);
});

test("I16 · la encuesta se completa SOLO con teclado, a 375 px, y pasa axe en cada tipo de pregunta", async ({ context, page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const email = await personaSinNivelar(context, "tec");
  await page.goto("/nivelacion");
  const siguiente = page.getByRole("button", { name: /^(Siguiente|Omitir|Terminar)$/ });

  for (let i = 1; i <= 10; i++) {
    await expect(page.getByText(`Pregunta ${i} de 10`)).toBeVisible();
    // El foco llega al título de la pregunta (anuncio a lector de pantalla)
    if (i > 1) await expect(page.getByRole("heading", { level: 2 })).toBeFocused();
    if (i === 1 || i === 3 || i === 8 || i === 10) await sinViolaciones(page);
    const desborda = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(desborda, `pregunta ${i}`).toBe(false);

    // Tab hasta el primer control de la pregunta (en la pregunta 1 antes hay que pasar por la navegación)
    for (let k = 0; k < 20 && !(await page.evaluate(() => ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName ?? ""))); k++) {
      await page.keyboard.press("Tab");
    }
    if (i === 10) await page.keyboard.type("Resumir actas");
    else if (i !== 3) await page.keyboard.press("Space"); // elige la opción (radio / escala). P3 se omite.
    for (let k = 0; k < 12 && !(await siguiente.evaluate((b) => b === document.activeElement)); k++) {
      await page.keyboard.press("Tab");
    }
    await expect(siguiente).toBeFocused();
    await page.keyboard.press("Enter");
  }
  await expect(page.getByRole("heading", { name: "Tu punto de partida" })).toBeVisible();
  await sinViolaciones(page);
  await expect.poll(async () => (await tomasDe(email)).length).toBe(1);
});

test("I11 · dos pestañas con la misma persona terminan con UNA toma", async ({ context }) => {
  const email = await personaSinNivelar(context, "dos");
  const a = await context.newPage();
  const b = await context.newPage();
  const respuestas = {
    P1: "legal", P2: "diario", P3: ["redactar"], P4: "verifico", P5: "seguido", P6: "tutorial", P7: "reviso-puntos", P8: "4", P9: "nada",
  };
  const [ra, rb] = await Promise.all(
    [a, b].map((p) => p.request.post("/api/nivelacion", { data: { respuestas } })),
  );
  expect([ra.status(), rb.status()].sort()).toEqual([200, 201]);
  expect(await tomasDe(email)).toHaveLength(1);
});

test("I3 · un participante no puede leer las respuestas de otra persona por API", async ({ context, browser }) => {
  const ana = await nuevoParticipante(context, "ana");
  void ana;
  const r = await context.request.get("/api/nivelacion");
  expect(r.status()).toBe(405);
  const ctxAnon = await browser.newContext({ baseURL: "http://localhost:3100" });
  const anon = await ctxAnon.request.post("/api/nivelacion", { data: { respuestas: {} }, maxRedirects: 0 });
  expect([401, 307, 308]).toContain(anon.status());
  await ctxAnon.close();
});
