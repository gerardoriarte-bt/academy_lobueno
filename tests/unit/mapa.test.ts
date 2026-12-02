import { describe, expect, it } from "vitest";
import { HABILIDADES_MAPA, NIVELES_MAPA, construirMapa, puedeEnlazar } from "@/lib/content/mapa";
import type { Ruta } from "@/lib/content/tipos";
import { calcularEstados, datosVacios } from "@/lib/unlock";
import type { RetoRef } from "@/lib/unlock/tipos";

/** `/mapa`: qué se muestra y qué se enlaza. El estado sale de lib/unlock (calcularEstados). */

type R = RetoRef & { titulo: string; nivel: 1 | 2 | 3 };
const r = (id: string, orden: number, extra: Partial<R> = {}): R => ({
  id,
  slug: id,
  orden,
  titulo: id,
  nivel: 1,
  recorrido: "tronco-comun",
  estado: "publicado",
  version: 1,
  pasos: [],
  ...extra,
});
const RUTAS: Ruta[] = [
  { id: "agentes", titulo: "Agentes", descripcion: "", paraQuien: "Todas", areas: ["marketing", "pm", "comunicaciones", "creativos", "legal"] },
  { id: "proyectos", titulo: "Proyectos", descripcion: "", paraQuien: "PM", areas: ["pm"] },
  { id: "vacia", titulo: "Vacía", descripcion: "", paraQuien: "Nadie", areas: ["legal"] },
];
const RETOS: R[] = [
  r("t1", 1),
  r("t2", 2),
  r("t3", 3),
  r("t4", 4, { bloquea: false }),
  r("a1", 1, { recorrido: "ruta", ruta: "agentes", nivel: 2 }),
  r("p1", 1, { recorrido: "ruta", ruta: "proyectos", nivel: 2 }),
  r("p2", 2, { recorrido: "ruta", ruta: "proyectos", nivel: 3, estado: "borrador" }),
];
const estadosCon = (entregados: string[], pasos: Record<string, string[]> = {}) => {
  const d = datosVacios();
  entregados.forEach((e) => d.entregados.add(e));
  Object.entries(pasos).forEach(([k, v]) => d.pasosHechos.set(k, new Set(v)));
  return calcularEstados(RETOS, d);
};
const mapa = (o: { entregados?: string[]; pasos?: Record<string, string[]>; area?: "pm" | "legal" | null; admin?: boolean } = {}) =>
  construirMapa({ retos: RETOS, rutas: RUTAS, estados: estadosCon(o.entregados ?? [], o.pasos), area: o.area ?? null, esSuperadmin: o.admin ?? false });

describe("contenido fijo del mapa (docs/mapa-de-retos.md §1)", () => {
  it("3 niveles con su frase y herramientas, y las 5 habilidades en orden", () => {
    expect(NIVELES_MAPA.map((n) => n.titulo)).toEqual(["Usas la IA con criterio", "Conectas piezas sin código", "Construyes e integras"]);
    expect(NIVELES_MAPA.every((n) => n.herramientas.length > 0 && n.linea.length > 0)).toBe(true);
    expect(HABILIDADES_MAPA.map((h) => h.titulo)).toEqual([
      "Pedir bien",
      "Consultar con criterio",
      "Delegar en un asistente",
      "Automatizar un flujo",
      "Diseñar agentes",
    ]);
  });
});

describe("construirMapa", () => {
  it("las rutas sin retos NO se muestran (mapa §5)", () => {
    expect(mapa().carriles.map((c) => c.ruta.id)).not.toContain("vacia");
    expect(mapa().carriles.map((c) => c.ruta.id).sort()).toEqual(["agentes", "proyectos"]);
  });

  it("el tronco va en orden y marca como opcional el que no bloquea", () => {
    const { tronco } = mapa();
    expect(tronco.map((n) => n.id)).toEqual(["t1", "t2", "t3", "t4"]);
    expect(tronco.map((n) => n.opcional)).toEqual([false, false, false, true]);
  });

  it("cada nodo trae el estado de la persona: completado, disponible, bloqueado y próximamente", () => {
    const m = mapa({ entregados: ["t1"] });
    expect(m.tronco.map((n) => n.estado)).toEqual(["completado", "disponible", "bloqueado", "disponible"]);
    expect(m.carriles.flatMap((c) => c.nodos).find((n) => n.id === "p2")!.estado).toBe("proximamente");
  });

  it("«Para tu área» destaca y sube la ruta recomendada, sin ocultar las demás (D12)", () => {
    const m = mapa({ area: "pm" });
    expect(m.carriles.map((c) => [c.ruta.id, c.recomendada])).toEqual([["agentes", true], ["proyectos", true]]);
    const legal = mapa({ area: "legal" });
    expect(legal.carriles.map((c) => [c.ruta.id, c.recomendada])).toEqual([["agentes", true], ["proyectos", false]]);
    const sinArea = mapa({ area: null });
    expect(sinArea.hayRecomendadas).toBe(false);
    expect(sinArea.carriles).toHaveLength(2);
  });

  it("una ruta recomendada pasa delante de una que no, aunque venga después en rutas.yml", () => {
    const rutas: Ruta[] = [{ ...RUTAS[0], areas: ["marketing"] }, { ...RUTAS[1], areas: ["pm"] }];
    const m = construirMapa({ retos: RETOS, rutas, estados: estadosCon([]), area: "pm", esSuperadmin: false });
    expect(m.carriles.map((c) => c.ruta.id)).toEqual(["proyectos", "agentes"]);
  });

  it("solo un reto es el actual (aria-current): el primero en curso; si no hay, el primer disponible", () => {
    const sinAvance = mapa();
    expect(sinAvance.tronco.filter((n) => n.actual).map((n) => n.id)).toEqual(["t1"]);
    const enCurso = mapa({ entregados: ["t1"], pasos: { t2: ["paso-1"] } });
    const actuales = [...enCurso.tronco, ...enCurso.carriles.flatMap((c) => c.nodos)].filter((n) => n.actual);
    expect(actuales.map((n) => n.id)).toEqual(["t2"]);
  });

  it("sin ningún reto abierto no hay actual", () => {
    const todo = construirMapa({
      retos: [r("x", 1, { estado: "borrador" })],
      rutas: [],
      estados: calcularEstados([r("x", 1, { estado: "borrador" })], datosVacios()),
      area: null,
      esSuperadmin: false,
    });
    expect(todo.tronco.some((n) => n.actual)).toBe(false);
  });
});

describe("enlaces: el estado manda (I4) y el superadmin ve todo (D7)", () => {
  it("una persona solo enlaza los retos abiertos", () => {
    expect(puedeEnlazar("completado", false)).toBe(true);
    expect(puedeEnlazar("en-curso", false)).toBe(true);
    expect(puedeEnlazar("disponible", false)).toBe(true);
    expect(puedeEnlazar("bloqueado", false)).toBe(false);
    expect(puedeEnlazar("proximamente", false)).toBe(false);
    const nodos = mapa().tronco;
    expect(nodos.find((n) => n.id === "t3")!.enlace).toBe(false);
  });

  it("el superadmin enlaza cualquier reto, también los bloqueados y los próximamente", () => {
    const m = mapa({ admin: true });
    const todos = [...m.tronco, ...m.carriles.flatMap((c) => c.nodos)];
    expect(todos.every((n) => n.enlace)).toBe(true);
    expect(todos.find((n) => n.id === "p2")!.estado).toBe("proximamente");
  });
});
