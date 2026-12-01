import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { calcularNivel, SCORING_VERSION, UMBRALES_V1, type Umbrales } from "../../lib/nivelacion/score.ts";
import { PREGUNTAS, validarRespuestas, type Respuestas } from "../../lib/nivelacion/cuestionario.ts";

type Caso = {
  nombre: string;
  respuestas: Respuestas;
  uso: number;
  criterio: number;
  nivelEsperado: 1 | 2 | 3;
};
const golden = JSON.parse(readFileSync(new URL("../fixtures/nivelacion-golden.json", import.meta.url), "utf8")) as {
  scoringVersion: string;
  casos: Caso[];
};

afterEach(() => vi.useRealTimers());

describe("I10 · golden set (docs/nivelacion.md §5)", () => {
  it("tiene 30 casos y cubre los bordes que pide el documento", () => {
    expect(golden.casos).toHaveLength(30);
    expect(golden.scoringVersion).toBe(SCORING_VERSION);
    const ids = new Set(golden.casos.map((c) => `${c.uso}/${c.criterio}`));
    // uso 4 / 5 y 8 / 9; uso 12 con criterio 3; uso 9 con criterio 4
    for (const par of ["4/0", "5/0", "8/6", "9/4", "9/3", "12/3", "12/6", "0/0"]) expect(ids, par).toContain(par);
    expect(golden.casos.some((c) => (c.respuestas.P3 as string[]).length === 0)).toBe(true);
    expect(golden.casos.some((c) => new Set(c.respuestas.P3).size === 7)).toBe(true);
    expect(new Set(golden.casos.map((c) => c.nivelEsperado))).toEqual(new Set([1, 2, 3]));
  });

  for (const caso of golden.casos) {
    it(`${caso.nombre} → nivel ${caso.nivelEsperado}`, () => {
      expect(calcularNivel(caso.respuestas)).toEqual({
        nivel: caso.nivelEsperado,
        uso: caso.uso,
        criterio: caso.criterio,
      });
    });
  }

  it("cada caso del golden pasa la validación del cuestionario (son respuestas posibles de verdad)", () => {
    for (const c of golden.casos) {
      const v = validarRespuestas(c.respuestas);
      expect(v.ok, c.nombre).toBe(true);
    }
  });
});

describe("I10 · umbrales (si alguien los mueve, el golden tiene que ponerse rojo)", () => {
  const umbralesMovidos: [string, Umbrales][] = [
    ["inicialMaxUso 3", { ...UMBRALES_V1, inicialMaxUso: 3 }],
    ["inicialMaxUso 5", { ...UMBRALES_V1, inicialMaxUso: 5 }],
    ["avanzadoMinUso 8", { ...UMBRALES_V1, avanzadoMinUso: 8 }],
    ["avanzadoMinUso 10", { ...UMBRALES_V1, avanzadoMinUso: 10 }],
    ["avanzadoMinCriterio 3", { ...UMBRALES_V1, avanzadoMinCriterio: 3 }],
    ["avanzadoMinCriterio 5", { ...UMBRALES_V1, avanzadoMinCriterio: 5 }],
  ];
  for (const [nombre, umbrales] of umbralesMovidos) {
    it(`con ${nombre} algún caso del golden cambia de nivel`, () => {
      const cambian = golden.casos.filter((c) => calcularNivel(c.respuestas, umbrales).nivel !== c.nivelEsperado);
      expect(cambian.length).toBeGreaterThan(0);
    });
  }
});

describe("I10 · función pura y determinística", () => {
  const base = golden.casos.find((c) => c.nombre.startsWith("uso 9 con criterio 4"))!;

  it("no depende de la fecha ni de la hora", () => {
    const resultados = ["2020-01-01T00:00:00Z", "2026-12-09T12:00:00Z", "2099-07-04T23:59:59Z"].map((f) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(f));
      return calcularNivel(base.respuestas);
    });
    expect(new Set(resultados.map((r) => JSON.stringify(r))).size).toBe(1);
    expect(resultados[0]).toEqual({ nivel: 3, uso: 9, criterio: 4 });
  });

  it("no depende del orden de las claves ni del orden de las opciones de P3", () => {
    const claves = Object.keys(base.respuestas).reverse();
    const barajada = Object.fromEntries(
      claves.map((k) => [k, k === "P3" ? [...(base.respuestas.P3 as string[])].reverse() : (base.respuestas as Record<string, unknown>)[k]]),
    ) as unknown as Respuestas;
    expect(calcularNivel(barajada)).toEqual(calcularNivel(base.respuestas));
  });

  it("no depende de lo que NO puntúa (P1, P8, P9, P10)", () => {
    const otro = { ...base.respuestas, P1: "legal", P8: "5", P9: "nada", P10: "Cualquier cosa" };
    expect(calcularNivel(otro)).toEqual(calcularNivel(base.respuestas));
  });

  it("llamarla dos veces da lo mismo y no modifica lo que recibe", () => {
    const copia = structuredClone(base.respuestas);
    const a = calcularNivel(base.respuestas);
    const b = calcularNivel(base.respuestas);
    expect(a).toEqual(b);
    expect(base.respuestas).toEqual(copia);
  });

  it("una respuesta desconocida o ausente puntúa 0 y no rompe", () => {
    expect(calcularNivel({})).toEqual({ nivel: 1, uso: 0, criterio: 0 });
    expect(calcularNivel({ P2: "inventada", P3: ["x"] as never })).toEqual({ nivel: 1, uso: 0, criterio: 0 });
    // `__proto__` / `constructor` no son opciones (Object.hasOwn)
    expect(calcularNivel({ P2: "constructor", P4: "__proto__" })).toEqual({ nivel: 1, uso: 0, criterio: 0 });
  });

  it("P3 cuenta opciones distintas y válidas: repetidas e inventadas no suman amplitud", () => {
    const con = (p3: string[]) => calcularNivel({ P3: p3 } as Partial<Respuestas>).uso;
    expect(con([])).toBe(0);
    expect(con(["redactar", "redactar", "redactar", "redactar", "redactar"])).toBe(1);
    expect(con(["redactar", "resumir", "inventada", "otra", "x", "y"])).toBe(1);
    expect(con(["redactar", "resumir", "ideas"])).toBe(2);
    expect(con(["redactar", "resumir", "ideas", "datos"])).toBe(2);
    expect(con(["redactar", "resumir", "ideas", "datos", "imagenes"])).toBe(3);
  });
});

describe("cuestionario", () => {
  it("tiene 10 preguntas P1…P10 y solo P3 y P10 son opcionales", () => {
    expect(PREGUNTAS.map((p) => p.id)).toEqual(["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8", "P9", "P10"]);
    expect(PREGUNTAS.filter((p) => p.opcional).map((p) => p.id)).toEqual(["P3", "P10"]);
  });

  it("el copy es español neutro con «tú» (sin voseo)", () => {
    const texto = JSON.stringify(PREGUNTAS);
    expect(texto).not.toMatch(/\b(vos|tenés|querés|sos|podés|marcá|elegí|usás|hacés)\b/i);
  });
});
