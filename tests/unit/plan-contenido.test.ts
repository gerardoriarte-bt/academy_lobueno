import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { cargarContenido, cargarPlan } from "@/lib/content/cargar";

/** `content/plan.yml`: se valida con Zod y contra rutas.yml; una idea que ya es reto da aviso. */

const RAIZ = process.cwd();
const PUBLIC = path.join(RAIZ, "public");
const VALIDO = readFileSync(path.join(RAIZ, "tests/fixtures/contenido/valido.mdx"), "utf8"); // id: valido
const tmps: string[] = [];
afterAll(() => tmps.forEach((d) => rmSync(d, { recursive: true, force: true })));

const RUTAS = "demo:\n  titulo: Demo\n  descripcion: x\n  para_quien: x\n  areas: [legal]\n";
const IDEA = (extra = "") => `  - id: idea-uno
    titulo: Idea uno
    ruta: demo
    nivel: 2
    areas: [legal]
    estado: idea
    prioridad: 1
${extra}`;

function armar(plan: string | null, extra: Record<string, string> = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "academia-plan-"));
  tmps.push(dir);
  writeFileSync(path.join(dir, "rutas.yml"), RUTAS);
  copyFileSync(path.join(RAIZ, "content/glosario.yml"), path.join(dir, "glosario.yml"));
  if (plan !== null) writeFileSync(path.join(dir, "plan.yml"), plan);
  for (const [rel, texto] of Object.entries(extra)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), texto);
  }
  return dir;
}
const errores = (dir: string) => cargarContenido(dir, PUBLIC).errores.map((e) => `${e.archivo}: ${e.mensaje}`).join("\n");

describe("plan.yml", () => {
  it("sin archivo no hay plan ni error", () => {
    const r = cargarContenido(armar(null), PUBLIC);
    expect(r.plan).toEqual({ rutasPlaneadas: [], ideas: [] });
    expect(r.errores).toEqual([]);
  });

  it("el plan del repo es válido y sigue el orden de entregas por fases (entrega 2026-12-08d)", () => {
    const r = cargarContenido(path.join(RAIZ, "content"), PUBLIC);
    expect(r.errores).toEqual([]);
    // `documentos` y `datos` pasaron a la rama `analisis`; `comunicacion`, a `creativa`.
    expect(r.plan.rutasPlaneadas).toEqual([]);
    const porRuta = (ruta: string) => r.plan.ideas.filter((i) => i.ruta === ruta);
    expect(porRuta("camino-comun")).toHaveLength(15);
    expect(porRuta("camino-comun").every((i) => i.estado === "en-escritura")).toBe(true);
    expect(porRuta("analisis")).toHaveLength(8);
    expect(porRuta("analisis").every((i) => i.prioridad === 3 && i.estado === "en-escritura")).toBe(true);
    expect(porRuta("atajos")).toHaveLength(11);
    expect(porRuta("atajos").every((i) => i.nivel === undefined && i.prioridad === 5)).toBe(true);
  });

  it("una idea válida y una ruta planeada se cargan", () => {
    const { plan, errores: e } = cargarPlan(
      armar(`rutas_planeadas:\n  nueva:\n    titulo: Nueva\n    para_quien: Alguien\n    areas: [pm]\nideas:\n${IDEA()}`),
    );
    expect(e).toEqual([]);
    expect(plan.rutasPlaneadas).toEqual([{ id: "nueva", titulo: "Nueva", paraQuien: "Alguien", areas: ["pm"] }]);
    expect(plan.ideas[0]).toMatchObject({ id: "idea-uno", nivel: 2, prioridad: 1 });
  });

  it.each([
    ["una prioridad fuera de 1–5", IDEA().replace("prioridad: 1", "prioridad: 9"), /prioridad/],
    ["un estado inventado", IDEA().replace("estado: idea", "estado: lista"), /estado/],
    ["una idea de ruta sin nivel", IDEA().replace("    nivel: 2\n", ""), /nivel/],
    ["un atajo con nivel", IDEA().replace("ruta: demo", "ruta: atajos"), /un atajo no tiene nivel/],
    ["un área inventada", IDEA().replace("areas: [legal]", "areas: [ventas]"), /areas/],
    ["un campo desconocido", IDEA("    colorcito: rojo\n"), /colorcito|Unrecognized/],
  ])("%s falla", (_n, ideas, patron) => {
    expect(errores(armar(`ideas:\n${ideas}`))).toMatch(patron);
  });

  it("una idea con una ruta que no existe (ni planeada ni atajos) falla", () => {
    expect(errores(armar(`ideas:\n${IDEA().replace("ruta: demo", "ruta: fantasma")}`))).toMatch(/ruta «fantasma»/);
  });

  it("una idea de una ruta planeada o de atajos es válida", () => {
    const plan = `rutas_planeadas:\n  nueva:\n    titulo: N\n    para_quien: P\nideas:\n${IDEA().replace("ruta: demo", "ruta: nueva")}`;
    expect(errores(armar(plan))).toBe("");
  });

  it("ids de idea repetidos fallan", () => {
    expect(errores(armar(`ideas:\n${IDEA()}${IDEA()}`))).toMatch(/«idea-uno» está repetido/);
  });

  it("una ruta planeada que ya está en rutas.yml falla (cuando se publica, se quita del plan)", () => {
    const plan = "rutas_planeadas:\n  demo:\n    titulo: D\n    para_quien: P\n";
    expect(errores(armar(plan))).toMatch(/«demo» ya existe en rutas.yml/);
  });

  it("avisa (sin fallar) si una idea ya existe como reto con el mismo id", () => {
    const dir = armar(`ideas:\n${IDEA().replace("idea-uno", "valido")}`, { "retos/tronco-comun-01-valido.mdx": VALIDO });
    const r = cargarContenido(dir, PUBLIC);
    expect(r.errores.filter((e) => e.archivo === "plan.yml")).toEqual([]);
    expect(r.avisos.map((a) => `${a.archivo} ${a.mensaje}`).join("\n")).toMatch(/plan\.yml.*«valido» ya existe como reto/);
  });

  it("una idea con un id que no es de ningún reto no avisa", () => {
    const dir = armar(`ideas:\n${IDEA()}`, { "retos/tronco-comun-01-valido.mdx": VALIDO });
    expect(cargarContenido(dir, PUBLIC).avisos.filter((a) => a.archivo === "plan.yml")).toEqual([]);
  });
});

describe("Admin · Retos: lista «Qué verificar»", () => {
  it("extrae los VERIFICAR del cuerpo (con su paso) y del frontmatter", async () => {
    const { extraerVerificar } = await import("@/lib/admin/retos");
    const mdx = [
      "---",
      "id: x",
      "url: https://ejemplo.invalid   # VERIFICAR: que abra en español",
      "---",
      "{/* VERIFICAR al grabar los videos: nombre del botón */}",
      '<Paso id="uno" titulo="Crea el cuaderno">',
      "  Toca «Crear». {/* VERIFICAR: nombre en español */}",
      "</Paso>",
    ].join("\n");
    expect(extraerVerificar(mdx)).toEqual([
      { donde: "Datos del reto", texto: "que abra en español" },
      { donde: "General", texto: "nombre del botón" },
      { donde: "Crea el cuaderno", texto: "nombre en español" },
    ]);
  });
  it("un reto verificado no tiene nada que verificar", async () => {
    const { extraerVerificar } = await import("@/lib/admin/retos");
    expect(extraerVerificar("---\nid: x\n---\n<Paso id=\"a\" titulo=\"A\">Hola</Paso>")).toEqual([]);
  });
});
