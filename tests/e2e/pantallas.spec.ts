import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { entrarComo, PARTICIPANTE, SUPERADMIN } from "./helpers";

type Quien = "participante" | "admin" | null;
const PANTALLAS: { nombre: string; ruta: string; quien: Quien }[] = [
  { nombre: "Inicio", ruta: "/", quien: "participante" },
  { nombre: "Catálogo", ruta: "/catalogo", quien: "participante" },
  { nombre: "Reto (en curso)", ruta: "/reto/tu-primer-bot", quien: "participante" },
  { nombre: "Reto (bloqueado)", ruta: "/reto/automatiza-un-mail", quien: "participante" },
  { nombre: "Nivelación", ruta: "/nivelacion", quien: "participante" },
  { nombre: "Admin · Personas", ruta: "/admin/personas", quien: "admin" },
  { nombre: "Admin · Entregas", ruta: "/admin/entregas", quien: "admin" },
  { nombre: "Admin · Acceso", ruta: "/admin/acceso", quien: "admin" },
  { nombre: "Ingresar", ruta: "/ingresar", quien: null },
  { nombre: "Pide acceso", ruta: "/pide-acceso", quien: null },
  { nombre: "Sin permiso", ruta: "/sin-permiso", quien: null },
];

// Las pantallas del participante exigen sesión (S1): todo el archivo entra como participante.
test.beforeEach(async ({ context }) => {
  await entrarComo(context, PARTICIPANTE);
});
const ANCHOS = [375, 1280];

async function sinViolaciones(page: Page) {
  const r = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(
    graves.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`),
  ).toEqual([]);
}

for (const ancho of ANCHOS) {
  for (const p of PANTALLAS) {
    test(`axe + sin scroll horizontal · ${p.nombre} · ${ancho}px`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: 800 });
      if (p.quien === "admin") await entrarComo(page.context(), SUPERADMIN);
      if (p.quien === null) await page.context().clearCookies();
      await page.goto(p.ruta);
      // Que no haya terminado en otra pantalla (p. ej. /ingresar) por una sesión que no entró.
      expect(new URL(page.url()).pathname).toBe(p.ruta);
      await expect(page.locator("h1")).toBeVisible();
      await sinViolaciones(page);
      const desborda = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(desborda).toBe(false);
    });
  }
}

test("axe con el reto desplegado (pasos, Me trabé y Si algo falla abiertos)", async ({ page }) => {
  for (const ancho of ANCHOS) {
    await page.setViewportSize({ width: ancho, height: 800 });
    await page.goto("/reto/tu-primer-bot");
    await page.getByRole("button", { name: "Me trabé" }).first().click();
    await page.getByRole("button", { name: "Si algo falla" }).click();
    await sinViolaciones(page);
  }
});

test("axe con el popover de glosario abierto", async ({ page }) => {
  await page.goto("/reto/tu-primer-bot");
  await page.getByRole("button", { name: /Paso 1 de 6/ }).click();
  await page.getByRole("button", { name: "workflow", exact: true }).click();
  await expect(page.getByText("Una receta de pasos")).toBeVisible();
  await sinViolaciones(page);
});

test("teclado: abrir un paso con Enter, marcarlo hecho y se abre el siguiente", async ({ page }) => {
  await page.goto("/reto/tu-primer-bot");
  // El participante de ejemplo ya hizo los pasos 1 y 2: el paso 3 llega abierto.
  const paso3 = page.getByRole("button", { name: /Paso 3 de 6/ });
  const paso4 = page.getByRole("button", { name: /Paso 4 de 6/ });
  await expect(paso3).toHaveAttribute("aria-expanded", "true");
  await expect(paso4).toHaveAttribute("aria-expanded", "false");

  // Cierra el paso 3 y vuelve a abrirlo con el teclado.
  await paso3.focus();
  await page.keyboard.press("Enter");
  await expect(paso3).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Space");
  await expect(paso3).toHaveAttribute("aria-expanded", "true");

  // Marca hecho con el teclado.
  await page.getByRole("button", { name: "Marcar como hecho" }).focus();
  await page.keyboard.press("Enter");
  await expect(paso3).toHaveAttribute("aria-expanded", "false");
  await expect(paso4).toHaveAttribute("aria-expanded", "true");
  await expect(paso4).toBeFocused();
  await expect(page.getByRole("progressbar", { name: /Avance de/ })).toHaveAttribute("aria-valuenow", "3");
});

test("el catálogo filtra, usa aria-pressed y muestra el estado vacío", async ({ page }) => {
  await page.goto("/catalogo");
  await expect(page.getByText("Mostrando 4 de 4 retos")).toBeVisible();
  const chip = page.getByRole("button", { name: "3 · Avanzado" });
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Ningún reto coincide con estos filtros" })).toBeVisible();
  await page.getByRole("main").getByRole("button", { name: "Quitar filtros" }).last().click();
  await expect(page.getByText("Mostrando 4 de 4 retos")).toBeVisible();
});

test("un reto bloqueado muestra el mensaje de bloqueo y los 4 estados están en texto", async ({ page }) => {
  await page.goto("/reto/automatiza-un-mail");
  await expect(page.getByText("Este reto todavía está bloqueado")).toBeVisible();
  await expect(page.getByText("Termina el reto 2 para abrirlo.")).toBeVisible();

  await page.goto("/catalogo");
  // El ejemplo no tiene un reto "Disponible" (el reto 3 está bloqueado hasta terminar el 2).
  for (const texto of ["Completado", "En curso", "Bloqueado"]) {
    await expect(page.getByText(texto, { exact: true }).first()).toBeVisible();
  }
  await expect(page.getByText("Se abre al terminar «Tu primer bot».")).toBeVisible();
});

test("nivelación: 10 preguntas, Atrás y resultado en lenguaje humano", async ({ page }) => {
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
      await page.getByRole("button", { name: "Siguiente" }).click();
    }
    await page.getByRole("button", { name: i === 10 ? "Terminar" : "Siguiente" }).click();
  }
  await expect(page.getByRole("heading", { name: "Tu punto de partida" })).toBeVisible();
  await expect(page.getByText("Estás empezando")).toBeVisible();
  await expect(page.getByText(/puntaje|\d+ puntos/i)).toHaveCount(0);
});
