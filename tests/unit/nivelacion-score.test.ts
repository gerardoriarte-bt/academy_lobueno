import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { calcularNivel, calcularPerfil, SCORING_VERSION, UMBRALES_V2, type Perfil, type Umbrales } from "../../lib/nivelacion/score.ts";
import { calcularDelta, calcularIndicadores, medianaOrdinal } from "../../lib/nivelacion/indicadores.ts";
import { CUESTIONARIO_VERSION, PREGUNTAS, validarRespuestas, type Respuestas } from "../../lib/nivelacion/cuestionario.ts";

type Caso = {
  nombre: string;
  respuestas: Respuestas;
  uso: number;
  criterio: number;
  nivelEsperado: 1 | 2 | 3;
  perfilEsperado: Perfil;
};
const golden = JSON.parse(readFileSync(new URL("../fixtures/nivelacion-golden.json", import.meta.url), "utf8")) as {
  scoringVersion: string;
  casos: Caso[];
};

afterEach(() => vi.useRealTimers());

describe("I10 · golden set (CAMBIOS.md §3)", () => {
  it("tiene 30 casos y cubre los bordes que pide la entrega", () => {
    expect(golden.casos).toHaveLength(30);
    expect(golden.scoringVersion).toBe(SCORING_VERSION);
    expect(SCORING_VERSION).toBe("2");
    expect(CUESTIONARIO_VERSION).toBe("3");
    const ids = new Set(golden.casos.map((c) => `${c.uso}/${c.criterio}`));
    // uso 4 / 5, uso 7 / 8, uso 11 con criterio 3, y los dos lados del criterio 4 en uso 8
    for (const par of ["4/0", "5/0", "7/6", "8/3", "8/4", "11/3", "11/4", "0/0"]) expect(ids, par).toContain(par);
    expect(golden.casos.some((c) => c.respuestas.E6.length === 0)).toBe(true);
    expect(golden.casos.some((c) => new Set(c.respuestas.E6).size === 7)).toBe(true);
    expect(new Set(golden.casos.map((c) => c.nivelEsperado))).toEqual(new Set([1, 2, 3]));
    expect(new Set(golden.casos.map((c) => c.perfilEsperado))).toEqual(
      new Set(["avanzado", "entusiasta-sin-red", "cauteloso", "inicial"]),
    );
  });

  for (const caso of golden.casos) {
    it(`${caso.nombre} → nivel ${caso.nivelEsperado}, perfil ${caso.perfilEsperado}`, () => {
      expect(calcularNivel(caso.respuestas)).toEqual({
        nivel: caso.nivelEsperado,
        uso: caso.uso,
        criterio: caso.criterio,
      });
      expect(calcularPerfil(caso.respuestas)).toBe(caso.perfilEsperado);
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
    ["inicialMaxUso 3", { ...UMBRALES_V2, inicialMaxUso: 3 }],
    ["inicialMaxUso 5", { ...UMBRALES_V2, inicialMaxUso: 5 }],
    ["avanzadoMinUso 7", { ...UMBRALES_V2, avanzadoMinUso: 7 }],
    ["avanzadoMinUso 9", { ...UMBRALES_V2, avanzadoMinUso: 9 }],
    ["avanzadoMinCriterio 3", { ...UMBRALES_V2, avanzadoMinCriterio: 3 }],
    ["avanzadoMinCriterio 5", { ...UMBRALES_V2, avanzadoMinCriterio: 5 }],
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
    const resultados = ["2020-01-01T00:00:00Z", "2026-12-09T12:00:00Z", "2099-07-04T23:59:59Z", "2099-07-05T00:00:01Z"].map((f) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(f));
      return [calcularNivel(base.respuestas), calcularPerfil(base.respuestas)];
    });
    expect(new Set(resultados.map((r) => JSON.stringify(r))).size).toBe(1);
    expect(resultados[0][0]).toEqual({ nivel: 3, uso: 9, criterio: 4 });
  });

  it("no depende del orden de las claves ni del orden de las opciones de E6", () => {
    const claves = Object.keys(base.respuestas).reverse();
    const barajada = Object.fromEntries(
      claves.map((k) => [k, k === "E6" ? [...base.respuestas.E6].reverse() : (base.respuestas as Record<string, unknown>)[k]]),
    ) as unknown as Respuestas;
    expect(calcularNivel(barajada)).toEqual(calcularNivel(base.respuestas));
    expect(calcularPerfil(barajada)).toBe(calcularPerfil(base.respuestas));
  });

  it("el nivel no depende de lo que NO puntúa (E1, E2, E4, E5, E10…E17)", () => {
    const otro = {
      ...base.respuestas,
      E1: "legal",
      E2: "si",
      E4: { gemini: "personal", chatgpt: "personal", claude: "no", copilot: "no", otra: "no" },
      E5: "Cualquier cosa",
      E10: "pego-tal-cual",
      E11: "no",
      E12: "mas-5h",
      E13: "desconfianza",
      E14: "nada",
      E15: "nada",
      E16: "Cualquier cosa",
      E17: "si",
    };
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
    expect(calcularNivel({ E3: "inventada", E6: ["x"] as never })).toEqual({ nivel: 1, uso: 0, criterio: 0 });
    // `__proto__` / `constructor` no son opciones (Object.hasOwn)
    expect(calcularNivel({ E3: "constructor", E8: "__proto__" })).toEqual({ nivel: 1, uso: 0, criterio: 0 });
    expect(calcularPerfil({})).toBe("inicial");
  });

  it("E6 cuenta opciones distintas y válidas: repetidas e inventadas no suman amplitud", () => {
    const con = (e6: string[]) => calcularNivel({ E6: e6 } as Partial<Respuestas>).uso;
    expect(con([])).toBe(0);
    expect(con(["redactar", "redactar", "redactar", "redactar", "redactar"])).toBe(1);
    expect(con(["redactar", "resumir", "inventada", "otra", "x", "y"])).toBe(1);
    expect(con(["redactar", "resumir", "ideas"])).toBe(2);
    expect(con(["redactar", "resumir", "ideas", "datos"])).toBe(2);
    expect(con(["redactar", "resumir", "ideas", "datos", "imagenes-video"])).toBe(3);
  });
});

describe("perfiles (CAMBIOS.md §3)", () => {
  const sinRed = (e4: Record<string, string>, e10: string, extra: Partial<Respuestas> = {}) =>
    calcularPerfil({ E3: "dias-1", E6: ["redactar"], E7: "preguntas-sueltas", E8: "verifico", E9: "reviso-puntos", E4: e4, E10: e10, ...extra });
  const HERR = { gemini: "no", chatgpt: "no", claude: "no", copilot: "no", otra: "no" };

  it("la cuenta personal pesa solo con E10 ≤ 1", () => {
    expect(sinRed({ ...HERR, chatgpt: "personal" }, "pego-tal-cual")).toBe("entusiasta-sin-red");
    expect(sinRed({ ...HERR, chatgpt: "personal" }, "pego-empresa")).toBe("entusiasta-sin-red");
    expect(sinRed({ ...HERR, chatgpt: "personal" }, "quito-datos")).toBe("cauteloso");
    expect(sinRed({ ...HERR, chatgpt: "empresa" }, "pego-tal-cual")).toBe("cauteloso");
    expect(sinRed({ ...HERR, chatgpt: "no" }, "pego-tal-cual")).toBe("cauteloso");
  });

  it("el perfil no se le muestra a la persona: no sale en la API de la nivelación ni en el resultado", () => {
    const fuente = readFileSync(new URL("../../app/api/nivelacion/route.ts", import.meta.url), "utf8");
    expect(fuente).not.toMatch(/perfil/i);
  });
});

describe("indicadores por toma (puros, recalculables: I18)", () => {
  const base = golden.casos.find((c) => c.nombre.startsWith("uso 9 con criterio 4"))!.respuestas;
  it("cada indicador sale de las respuestas crudas", () => {
    expect(calcularIndicadores({ ...base, E3: "dias-3-4" }).usoSemanal).toBe(true);
    expect(calcularIndicadores({ ...base, E3: "dias-2" }).usoSemanal).toBe(false);
    expect(calcularIndicadores({ ...base, E4: { gemini: "personal" } }).cuentaPersonal).toBe(true);
    expect(calcularIndicadores({ ...base, E4: { gemini: "empresa" } }).cuentaPersonal).toBe(false);
    expect(calcularIndicadores({ ...base, E10: "quito-datos" }).cuidadoDatos).toBe(true);
    expect(calcularIndicadores({ ...base, E10: "pego-empresa" }).cuidadoDatos).toBe(false);
    expect(calcularIndicadores({ ...base, E11: "si" }).conoceReglas).toBe(true);
    expect(calcularIndicadores({ ...base, E11: "mas-o-menos" }).conoceReglas).toBe(false);
    expect(calcularIndicadores({ ...base, E12: "3-5h" }).ahorro).toBe(3);
    expect(calcularIndicadores({ ...base, E12: "inventada" }).ahorro).toBeNull();
    expect(calcularIndicadores({ ...base, E13: "fomenta", E15: "1h", E7: "no-uso" })).toMatchObject({
      entorno: "fomenta",
      tiempoAprender: "1h",
      profundidad: "no-uso",
    });
  });

  it("la mediana es ordinal y, con cantidad par, toma la inferior", () => {
    expect(medianaOrdinal([])).toBeNull();
    expect(medianaOrdinal([4, 0, 2])).toBe(2);
    expect(medianaOrdinal([1, 3])).toBe(1);
    expect(medianaOrdinal([0, 1, 3, 4])).toBe(1);
  });
});

describe("Δ entre tomas (función lista; las tomas 2 y 3 están fuera del piloto)", () => {
  const antes = golden.casos.find((c) => c.nombre.startsWith("uso 5 (borde bajo"))!.respuestas;
  const despues = golden.casos.find((c) => c.nombre.startsWith("uso 8 con criterio 4"))!.respuestas;

  it("sin cambios reales da 0 aunque se mueva un umbral entre una toma y otra", () => {
    expect(calcularDelta(despues, despues)).toEqual({ nivel: 0, usoSemanal: 0, cuentaPersonal: 0, ahorro: 0 });
    expect(calcularDelta(despues, despues, { ...UMBRALES_V2, avanzadoMinUso: 10 }).nivel).toBe(0);
  });

  it("mide la mejora con los mismos umbrales en ambas tomas", () => {
    const d = calcularDelta(antes, despues);
    expect(d.nivel).toBe(1);
    expect(d.usoSemanal).toBe(1);
    expect(d.ahorro).toBe(1);
  });
});

describe("cuestionario", () => {
  it("tiene 18 preguntas: E1…E17 más EMPRESA (segunda); E2–E17 no se renumeran y solo E5, E6 y E16 son opcionales", () => {
    const ids = PREGUNTAS.map((p) => p.id);
    expect(ids).toHaveLength(18);
    expect(ids.slice(0, 3)).toEqual(["E1", "EMPRESA", "E2"]);
    expect(ids.filter((id) => id !== "EMPRESA")).toEqual(Array.from({ length: 17 }, (_, i) => `E${i + 1}`));
    expect(PREGUNTAS.filter((p) => p.opcional).map((p) => p.id)).toEqual(["E5", "E6", "E16"]);
  });

  it("E4 es una grilla herramienta × cuenta y lleva el texto de privacidad del dueño", () => {
    const e4 = PREGUNTAS.find((p) => p.id === "E4")!;
    expect(e4.tipo).toBe("grilla");
    expect(e4.filas!.map((f) => f.texto)).toEqual(["Gemini", "ChatGPT", "Claude", "Copilot", "Otra"]);
    expect(e4.columnas!.map((c) => c.texto)).toEqual(["No la usé", "Cuenta de la empresa", "Cuenta personal"]);
    expect(e4.nota).toBe(
      "Tus respuestas sobre herramientas y cuentas solo se ven agrupadas por área. No es para controlar: es para saber qué herramientas necesita el equipo.",
    );
  });

  it("el copy es español neutro con «tú» (sin voseo)", () => {
    const texto = JSON.stringify(PREGUNTAS);
    expect(texto).not.toMatch(/\b(vos|tenés|querés|sos|podés|marcá|elegí|usás|hacés)\b/i);
  });
});
