import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { conBase, emailUnico, entrarComo, invitarEnBase, nuevoParticipante, SUPERADMIN } from "./helpers";

/**
 * S2b sobre el contenido de prueba (tests/fixtures/content-app): caminos (D13, I26), rutas en el
 * catálogo (D12), etiquetas de requisitos y la descripción en texto cuando falta un video.
 */

const RUTA_RETO = "reto-con-caminos";

async function sinViolaciones(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

async function desbloquear(email: string, slug: string) {
  await conBase(async (sql) => {
    await sql`insert into desbloqueos_manuales (user_id, reto_slug) select id, ${slug} from users where email = ${email} on conflict do nothing`;
  });
}

test("D12 · el catálogo agrupa por tronco común y por ruta, con etiquetas de requisitos, y filtra por cualquier categoría", async ({ page, context }) => {
  await nuevoParticipante(context, "s2b-cat");
  await page.goto("/catalogo");
  await expect(page.getByRole("heading", { level: 2, name: "Tronco común" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: /Ruta de prueba/ })).toBeVisible();
  await expect(page.getByText("Se abre al terminar el tronco común; después, en orden.")).toBeVisible();

  const tarjeta = page.getByRole("article").filter({ hasText: "Reto con caminos" });
  await expect(tarjeta.getByText("Mac con chip Apple")).toBeVisible();
  await expect(tarjeta.getByText("Requiere código")).toBeVisible();
  await expect(tarjeta.getByText("En inglés")).toBeVisible();
  // Está bloqueado: no hay enlace para abrirlo.
  await expect(tarjeta.getByRole("link")).toHaveCount(0);

  // El reto tiene dos categorías: aparece al filtrar por la segunda (no solo por la principal).
  await page.getByLabel("Categoría").selectOption("automatizacion");
  await expect(page.getByRole("heading", { level: 3, name: "Reto con caminos" })).toBeVisible();
  await page.getByLabel("Categoría").selectOption("prompts-criterio");
  await expect(page.getByRole("heading", { level: 3, name: "Reto con caminos" })).toHaveCount(0);
  await sinViolaciones(page);
});

test("I26 · elegir y cambiar de camino conserva el progreso común; los pasos son los comunes más los del camino", async ({ page, context }) => {
  const email = await nuevoParticipante(context, "s2b-cam");
  await desbloquear(email, RUTA_RETO);
  await page.goto(`/reto/${RUTA_RETO}`);

  await expect(page.getByRole("heading", { level: 2, name: "Elige tu camino" })).toBeVisible();
  await expect(page.getByText("Una cuenta de trabajo de Google")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Cómo lo aplicas" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Materiales" })).toBeVisible();
  await expect(page.getByText("Para revisar qué datos puedes usar.")).toBeVisible();
  // Sin camino solo se ven los pasos comunes.
  await expect(page.getByRole("button", { name: /Paso con Google/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Primer paso común/ })).toBeVisible();

  await page.getByRole("button", { name: /Elegir el camino Con Claude/ }).click();
  await expect(page.getByText("Camino elegido")).toBeVisible();
  const barra = page.getByRole("progressbar", { name: /Avance de/ });
  // Comunes (2) + 2 de Claude = 4.
  await expect(barra).toHaveAttribute("aria-valuemax", "4");
  await expect(page.getByRole("button", { name: /Paso con Claude/ }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Paso con Google/ })).toHaveCount(0);

  // Un paso común hecho…
  await page.getByRole("button", { name: "Marcar como hecho" }).click();
  await expect(barra).toHaveAttribute("aria-valuenow", "1");

  // …se conserva al cambiar a Google: ahora son 3 pasos (2 comunes + 1) y el común sigue hecho.
  await page.getByRole("button", { name: /Elegir el camino Con Google/ }).click();
  await expect(barra).toHaveAttribute("aria-valuemax", "3");
  await expect(barra).toHaveAttribute("aria-valuenow", "1");
  await expect(page.getByRole("button", { name: /Paso con Google/ }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Paso con Claude/ })).toHaveCount(0);

  // Y también después de recargar: el camino y el progreso están en la base.
  await page.reload();
  await expect(page.getByRole("progressbar", { name: /Avance de/ })).toHaveAttribute("aria-valuemax", "3");
  await expect(page.getByRole("progressbar", { name: /Avance de/ })).toHaveAttribute("aria-valuenow", "1");
  await sinViolaciones(page);
});

test("el selector de camino se opera con teclado", async ({ page, context }) => {
  const email = await nuevoParticipante(context, "s2b-teclado");
  await desbloquear(email, RUTA_RETO);
  await page.goto(`/reto/${RUTA_RETO}`);
  const elegir = page.getByRole("button", { name: /Elegir el camino Con Google/ });
  await elegir.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Camino elegido")).toBeVisible();
});

test("un <Media> que todavía no existe se muestra como texto (Ger ve el reto pendiente como vista previa)", async ({ page, context }) => {
  await invitarEnBase(SUPERADMIN).catch(() => {});
  await entrarComo(context, SUPERADMIN, { nivelar: "0" });
  await page.goto("/reto/automatiza-un-mail");
  await expect(page.getByText("Video en preparación")).toBeVisible();
  await expect(page.getByText("Un video que todavía no se grabó")).toBeVisible();
  await expect(page.locator("video")).toHaveCount(0);
  await sinViolaciones(page);
});

test("el inicio lista las rutas de content/rutas.yml con su conteo real", async ({ page, context }) => {
  await nuevoParticipante(context, emailUnico("s2b-ini").split("@")[0]);
  await page.goto("/");
  // Las rutas aparecen en el paso 2 del mapa animado del inicio.
  await expect(page.getByText("Ruta de prueba")).toBeVisible();
  await expect(page.getByText(/1 reto · Nivel 3/)).toBeVisible();
  await sinViolaciones(page);
});
