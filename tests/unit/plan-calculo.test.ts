import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  armarChecklist,
  construirMatriz,
  coberturaPorArea,
  esUniversal,
  resumirPlan,
  type AtajoPlan,
  type RetoPlan,
  type RutaPlan,
} from "@/lib/admin/plan-calculo";
import { cargarContenido } from "@/lib/content/cargar";
import { AREAS } from "@/lib/content/taxonomia";
import type { IdeaPlan } from "@/lib/content/tipos";

/**
 * Lógica pura de /admin/plan: matriz ruta × nivel, huecos, cobertura por área (coherente con
 * docs/mapa-de-retos.md §2.3) y checklist que se marca solo.
 */

let n = 0;
const reto = (p: Partial<RetoPlan> & Pick<RetoPlan, "nivel">): RetoPlan => {
  n += 1;
  return {
    id: `reto-${n}`,
    slug: `reto-${n}`,
    titulo: `Reto ${n}`,
    areas: ["todas"],
    recorrido: "ruta",
    orden: n,
    verificado: "pendiente",
    porVerificar: 0,
    ...p,
  };
};
const idea = (p: Partial<IdeaPlan> & Pick<IdeaPlan, "id" | "ruta">): IdeaPlan => ({
  titulo: p.id,
  areas: ["legal"],
  estado: "idea",
  prioridad: 3,
  ...p,
});
const TODAS = [...AREAS];

const RUTAS: RutaPlan[] = [
  { id: "agentes", titulo: "Agentes", areas: TODAS },
  { id: "creativa", titulo: "Creativa", areas: ["creativos", "comunicaciones", "marketing"] },
  { id: "proyectos", titulo: "Proyectos", areas: ["pm"] },
];
const RETOS: RetoPlan[] = [
  reto({ nivel: 1, recorrido: "tronco-comun", id: "t1" }),
  reto({ nivel: 2, ruta: "agentes", id: "a1" }),
  reto({ nivel: 3, ruta: "agentes", id: "a2" }),
  reto({ nivel: 3, ruta: "creativa", id: "c1", verificado: "2026-12-01" }),
  reto({ nivel: 2, ruta: "proyectos", id: "p1", verificado: "2026-12-01" }),
  reto({ nivel: 3, ruta: "proyectos", id: "p2", porVerificar: 4 }),
];

describe("matriz ruta × nivel", () => {
  const filas = construirMatriz({
    retos: RETOS,
    rutas: RUTAS,
    planeadas: [{ id: "documentos", titulo: "Documentos" }],
    atajos: [],
    ideas: [
      idea({ id: "i-creativa-n2", ruta: "creativa", nivel: 2, prioridad: 2 }),
      idea({ id: "i-doc-n2", ruta: "documentos", nivel: 2, estado: "en-escritura" }),
      idea({ id: "i-atajo", ruta: "atajos" }),
    ],
  });
  const fila = (id: string) => filas.find((f) => f.id === id)!;

  it("las filas son el tronco común, cada ruta, las planeadas y los atajos, en ese orden", () => {
    expect(filas.map((f) => f.id)).toEqual(["tronco-comun", "agentes", "creativa", "proyectos", "documentos", "atajos"]);
  });

  it("cada reto real es un chip: verificado con check, pendiente con su conteo de VERIFICAR", () => {
    expect(fila("creativa").celdas[2].chips).toEqual([expect.objectContaining({ tipo: "verificado", id: "c1" })]);
    expect(fila("proyectos").celdas[2].chips).toEqual([expect.objectContaining({ tipo: "pendiente", id: "p2", porVerificar: 4 })]);
  });

  it("una celda esperada sin ningún reto real es hueco, aunque tenga una idea (la idea sale como chip)", () => {
    const n2 = fila("creativa").celdas[1];
    expect(n2.hueco).toBe(true);
    expect(n2.sinIdea).toBe(false);
    expect(n2.chips).toEqual([expect.objectContaining({ tipo: "idea", id: "i-creativa-n2" })]);
  });

  it("un hueco sin idea se marca aparte; una celda con reto real no es hueco", () => {
    expect(fila("documentos").celdas[2]).toMatchObject({ hueco: true, sinIdea: true });
    expect(fila("agentes").celdas.map((c) => c.hueco)).toEqual([false, false, false]);
  });

  it("el nivel 1 solo se espera en el tronco común; el tronco no espera n2 ni n3", () => {
    expect(fila("tronco-comun").celdas.map((c) => c.esperada)).toEqual([true, false, false]);
    expect(fila("agentes").celdas.map((c) => c.esperada)).toEqual([false, true, true]);
    expect(fila("tronco-comun").celdas.map((c) => c.hueco)).toEqual([false, false, false]);
  });

  it("una idea en escritura se distingue de una idea; una ruta planeada dice cuántos retos faltan para publicarse", () => {
    expect(fila("documentos").celdas[1].chips[0]).toMatchObject({ tipo: "en-escritura" });
    expect(fila("documentos")).toMatchObject({ planeada: true, retosReales: 0, faltanParaPublicar: 3 });
    expect(fila("agentes").faltanParaPublicar).toBe(1);
  });

  it("los atajos son una sola celda sin nivel; vacía es hueco", () => {
    const a = fila("atajos");
    expect(a.celdas).toHaveLength(1);
    expect(a.celdas[0]).toMatchObject({ nivel: null, hueco: true, sinIdea: false });
    const conAtajo = construirMatriz({
      retos: [],
      rutas: [],
      planeadas: [],
      atajos: [{ id: "x", titulo: "X", verificado: "2026-12-01" }],
      ideas: [],
    }).at(-1)!;
    expect(conAtajo.celdas[0]).toMatchObject({ hueco: false });
  });

  it("una idea que ya existe como reto no sale como idea: sale el reto", () => {
    const f = construirMatriz({
      retos: [reto({ nivel: 2, ruta: "creativa", id: "ya-existe", verificado: "2026-12-01" })],
      rutas: [RUTAS[1]],
      planeadas: [],
      atajos: [],
      ideas: [idea({ id: "ya-existe", ruta: "creativa", nivel: 2 })],
    }).find((x) => x.id === "creativa")!;
    expect(f.celdas[1].chips.map((c) => c.tipo)).toEqual(["verificado"]);
  });
});

describe("cobertura por área (mapa §2.3)", () => {
  const cob = (retos = RETOS, rutas = RUTAS) => Object.fromEntries(coberturaPorArea({ retos, rutas, planeadas: [] }).map((c) => [c.area, c]));

  it("agentes (recomendada para todas) no cuenta como ruta propia de nadie", () => {
    expect(esUniversal(RUTAS[0].areas)).toBe(true);
    expect(esUniversal(RUTAS[1].areas)).toBe(false);
  });

  it("sin ruta propia → ✗; ruta propia que salta al n3 → ⚠; ruta propia con n2 → ✓", () => {
    const c = cob();
    expect(c.legal.estado).toBe("sin-ruta-propia");
    expect(c.creativos.estado).toBe("falta-n2");
    expect(c.pm.estado).toBe("cubierta");
  });

  it("cuenta los retos reales de n2 y n3 de las rutas propias (no los de agentes)", () => {
    const c = cob();
    expect(c.pm).toMatchObject({ n2: 1, n3: 1 });
    expect(c.creativos).toMatchObject({ n2: 0, n3: 1 });
    expect(c.legal).toMatchObject({ n2: 0, n3: 0 });
  });

  it("una ruta planeada se lista como recomendada pero NO cuenta como ruta propia", () => {
    const [legal] = coberturaPorArea({
      retos: RETOS,
      rutas: RUTAS,
      planeadas: [{ id: "documentos", titulo: "Documentos", areas: ["legal"] }],
    }).filter((x) => x.area === "legal");
    expect(legal.rutasRecomendadas.map((r) => [r.id, r.planeada])).toEqual([["agentes", false], ["documentos", true]]);
    expect(legal.estado).toBe("sin-ruta-propia");
  });

  it("agregar un reto n2 a la ruta propia cambia ⚠ por ✓", () => {
    const conN2 = [...RETOS, reto({ nivel: 2, ruta: "creativa" })];
    expect(cob(conN2).creativos.estado).toBe("cubierta");
  });

  it("con el contenido REAL: la ruta `analisis` (entrega 2026-12-08d) cubre a legal y a marketing", () => {
    const real = cargarContenido(path.join(process.cwd(), "content"), path.join(process.cwd(), "public"));
    const retos = real.retos.map(
      (r): RetoPlan => ({ id: r.id, slug: r.slug, titulo: r.titulo, nivel: r.nivel, areas: r.areas, recorrido: r.recorrido, ruta: r.ruta, orden: r.orden, verificado: r.verificado, porVerificar: 0 }),
    );
    const c = Object.fromEntries(
      coberturaPorArea({ retos, rutas: real.rutas, planeadas: real.plan.rutasPlaneadas }).map((x) => [x.area, x.estado]),
    );
    expect(c).toEqual({
      marketing: "cubierta",
      pm: "cubierta",
      comunicaciones: "falta-n2",
      creativos: "falta-n2",
      legal: "cubierta",
    });
  });
});

describe("checklist de próximos pasos", () => {
  const filas = construirMatriz({ retos: [], rutas: [], planeadas: [{ id: "datos", titulo: "Datos" }], atajos: [], ideas: [] });

  it("ordena por prioridad (1 primero) y deja al final los huecos sin idea", () => {
    const items = armarChecklist({
      ideas: [idea({ id: "b", ruta: "datos", nivel: 2, prioridad: 3 }), idea({ id: "a", ruta: "datos", nivel: 3, prioridad: 1 })],
      retos: [],
      atajos: [],
      filas,
    });
    expect(items.slice(0, 2).map((i) => i.clave)).toEqual(["a", "b"]);
    expect(items.slice(2).every((i) => i.estado === "hueco" && i.prioridad === null)).toBe(true);
  });

  it("se marca sola solo cuando la idea ya es un reto VERIFICADO; si el reto está pendiente, no", () => {
    const ideas = [idea({ id: "x", ruta: "datos", nivel: 2 })];
    const pendiente = armarChecklist({ ideas, retos: [{ id: "x", verificado: "pendiente" }], atajos: [], filas: [] });
    expect(pendiente[0]).toMatchObject({ hecho: false, estado: "ya-es-reto" });
    const verificado = armarChecklist({ ideas, retos: [{ id: "x", verificado: "2026-12-02" }], atajos: [], filas: [] });
    expect(verificado[0]).toMatchObject({ hecho: true, estado: "hecho" });
    const sinReto = armarChecklist({ ideas, retos: [], atajos: [], filas: [] });
    expect(sinReto[0]).toMatchObject({ hecho: false, estado: "idea" });
  });

  it("un atajo verificado con el mismo id marca la idea del atajo", () => {
    const atajos: AtajoPlan[] = [{ id: "atajo-uno", titulo: "Uno", verificado: "2026-12-02" }];
    const [item] = armarChecklist({ ideas: [idea({ id: "atajo-uno", ruta: "atajos" })], retos: [], atajos, filas: [] });
    expect(item.hecho).toBe(true);
  });

  it("los huecos sin idea entran como paso; los huecos que ya tienen idea no se duplican", () => {
    const con = construirMatriz({
      retos: [],
      rutas: [],
      planeadas: [{ id: "datos", titulo: "Datos" }],
      atajos: [],
      ideas: [idea({ id: "d2", ruta: "datos", nivel: 2 })],
    });
    const items = armarChecklist({ ideas: [idea({ id: "d2", ruta: "datos", nivel: 2 })], retos: [], atajos: [], filas: con });
    const huecos = items.filter((i) => i.estado === "hueco").map((i) => i.clave);
    expect(huecos).toContain("hueco:datos:3");
    expect(huecos).not.toContain("hueco:datos:2");
  });
});

describe("resumen", () => {
  const ideas = [idea({ id: "i1", ruta: "a", nivel: 2 }), idea({ id: "i2", ruta: "a", nivel: 3, estado: "en-escritura" }), idea({ id: "ya", ruta: "a", nivel: 2 })];
  const retos = [
    { id: "r1", verificado: "2026-12-01", estado: "publicado" as const },
    { id: "r2", verificado: "pendiente", estado: "borrador" as const },
    { id: "ya", verificado: "pendiente", estado: "borrador" as const },
  ];

  it("cuenta publicados, verificados, pendientes, ideas y en escritura; la idea que ya es reto no cuenta como idea", () => {
    expect(resumirPlan({ retos, atajos: [], ideas })).toEqual({
      publicados: 1,
      verificados: 1,
      pendientes: 2,
      ideas: 1,
      enEscritura: 1,
      total: 5,
      porcentaje: 20,
    });
  });

  it("sin nada no divide por cero", () => {
    expect(resumirPlan({ retos: [], atajos: [], ideas: [] })).toMatchObject({ total: 0, porcentaje: 0 });
  });
});
