import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Respuestas } from "../../lib/nivelacion/cuestionario.ts";
import {
  calcularFortalezas,
  calcularMejoras,
  calcularResultado,
  MAX_ITEMS,
  MIN_ITEMS,
  SEMAFORO_DATOS,
  TITULAR_NIVEL,
} from "../../lib/nivelacion/resultado.ts";

const NINGUNA = { gemini: "no", chatgpt: "no", claude: "no", copilot: "no", otra: "no" };
/** Una persona «promedio»: ninguna regla especial salta salvo las de abajo. */
const BASE: Respuestas = {
  E1: "marketing",
  EMPRESA: "buentipo",
  E2: "no",
  E3: "dias-1",
  E4: NINGUNA,
  E6: ["redactar"],
  E7: "preguntas-sueltas",
  E8: "corrijo",
  E9: "reescribo",
  E10: "pego-empresa",
  E11: "mas-o-menos",
  E12: "nada",
  E13: "cada-uno",
  E14: "no-se-empezar",
  E15: "1h",
  E17: "no",
};
const con = (extra: Partial<Respuestas>): Respuestas => ({ ...BASE, ...extra });
const textos = (xs: { texto: string }[]) => xs.map((x) => x.texto).join(" | ");

describe("fortalezas: reglas puras desde las respuestas", () => {
  it("uso semanal (E3 de 3 días o más)", () => {
    expect(calcularFortalezas(con({ E3: "dias-3-4" })).join(" ")).toContain("casi todas las semanas");
    expect(calcularFortalezas(con({ E3: "dias-2" })).join(" ")).not.toContain("casi todas las semanas");
  });

  it("profundidad (E7): asistentes y plantillas, o contexto y ejemplos", () => {
    expect(calcularFortalezas(con({ E7: "asistentes-plantillas" })).join(" ")).toContain("asistentes o plantillas");
    expect(calcularFortalezas(con({ E7: "contexto-ejemplos" })).join(" ")).toContain("contexto y ejemplos");
    expect(calcularFortalezas(con({ E7: "no-uso" })).join(" ")).not.toMatch(/contexto y ejemplos|asistentes o plantillas/);
  });

  it("criterio (E8 y E9) y amplitud (E6)", () => {
    expect(calcularFortalezas(con({ E8: "verifico" })).join(" ")).toContain("Verificas en otra fuente");
    expect(calcularFortalezas(con({ E9: "cita-y-verifico" })).join(" ")).toContain("Revisas lo que la IA te entrega");
    expect(calcularFortalezas(con({ E6: ["redactar", "resumir", "ideas"] })).join(" ")).toContain("varias tareas distintas");
  });

  it("cuidado de datos (E10), reglas (E11) y tiempo para aprender (E15)", () => {
    expect(calcularFortalezas(con({ E10: "quito-datos" })).join(" ")).toContain("Cuidas los datos de clientes");
    expect(calcularFortalezas(con({ E11: "si" })).join(" ")).toContain("Tienes claro qué información");
    expect(calcularFortalezas(con({ E15: "2h-o-mas" })).join(" ")).toContain("tiempo para aprender");
    expect(calcularFortalezas(con({ E15: "30min", E11: "no", E10: "pego-tal-cual" })).join(" ")).not.toContain("tiempo para aprender");
  });

  it("nunca más de 3, aunque cumpla todas", () => {
    const todas = con({
      E3: "dias-5", E6: ["redactar", "resumir", "ideas", "datos", "imagenes-video"], E7: "automatizaciones",
      E8: "justifica-y-verifico", E9: "cita-y-verifico", E10: "reviso-reglas", E11: "si", E15: "2h-o-mas",
    });
    expect(calcularFortalezas(todas)).toHaveLength(MAX_ITEMS);
  });

  it("con poco uso igual hay al menos 2, sin inventar méritos que no tiene", () => {
    const f = calcularFortalezas(con({ E3: "dias-0", E6: [], E7: "no-uso", E8: "tal-cual", E9: "envio", E10: "pego-tal-cual", E11: "no", E15: "nada" }));
    expect(f.length).toBeGreaterThanOrEqual(MIN_ITEMS);
    expect(f.join(" ")).not.toMatch(/hábito|asistentes|Verificas|Cuidas/);
  });
});

describe("qué mejorar: reglas puras desde las respuestas", () => {
  it("datos bajos (E10 de 0 o 1) o «No» en E11: recomienda el semáforo de datos, con su enlace", () => {
    for (const extra of [{ E10: "pego-tal-cual" as const }, { E10: "pego-empresa" as const }, { E11: "no" as const, E10: "quito-datos" as const }]) {
      const m = calcularMejoras(con(extra));
      const semaforo = m.find((x) => x.recurso);
      expect(semaforo?.texto, JSON.stringify(extra)).toContain("semáforo de datos");
      expect(semaforo?.recurso).toEqual(SEMAFORO_DATOS);
    }
    expect(calcularMejoras(con({ E10: "reviso-reglas", E11: "si" })).find((x) => x.recurso)).toBeUndefined();
  });

  it("cuenta personal en E4: sugiere la cuenta de la empresa", () => {
    const m = calcularMejoras(con({ E4: { ...NINGUNA, chatgpt: "personal" }, E10: "reviso-reglas", E11: "si" }));
    expect(textos(m)).toContain("cuenta de la empresa");
    expect(textos(calcularMejoras(con({ E4: { ...NINGUNA, chatgpt: "empresa" }, E10: "reviso-reglas", E11: "si" })))).not.toContain("cuenta de la empresa");
  });

  it("criterio bajo, poco uso y poca profundidad", () => {
    const base = con({ E10: "reviso-reglas", E11: "si", E15: "2h-o-mas" });
    expect(textos(calcularMejoras({ ...base, E8: "tal-cual", E9: "envio" }))).toContain("Verifica en otra fuente");
    expect(textos(calcularMejoras({ ...base, E8: "verifico", E9: "reviso-puntos", E3: "dias-1" }))).toContain("Úsala más seguido");
    expect(textos(calcularMejoras({ ...base, E8: "verifico", E9: "reviso-puntos", E3: "dias-5", E7: "preguntas-sueltas" }))).toContain("contexto y ejemplos");
  });

  it("tiempo para aprender (E15) bajo", () => {
    const base = con({ E10: "reviso-reglas", E11: "si", E8: "verifico", E9: "reviso-puntos", E3: "dias-5", E7: "asistentes-plantillas", E6: ["redactar", "resumir", "ideas"] });
    expect(textos(calcularMejoras({ ...base, E15: "nada" }))).toContain("rato fijo cada semana");
    expect(textos(calcularMejoras({ ...base, E15: "1h" }))).not.toContain("rato fijo cada semana");
  });

  it("el orden de prioridad pone los datos primero y nunca pasa de 3", () => {
    const peor = con({ E3: "dias-0", E4: { ...NINGUNA, claude: "personal" }, E6: [], E7: "no-uso", E8: "tal-cual", E9: "envio", E10: "pego-tal-cual", E11: "no", E15: "nada" });
    const m = calcularMejoras(peor);
    expect(m).toHaveLength(MAX_ITEMS);
    expect(m[0].recurso).toEqual(SEMAFORO_DATOS);
  });

  it("siempre hay al menos 2, también para quien lo hace todo bien", () => {
    const mejor = con({
      E3: "dias-5", E4: { ...NINGUNA, claude: "empresa" }, E6: ["redactar", "resumir", "ideas", "datos", "imagenes-video"],
      E7: "automatizaciones", E8: "justifica-y-verifico", E9: "cita-y-verifico", E10: "reviso-reglas", E11: "si", E15: "2h-o-mas",
    });
    expect(calcularMejoras(mejor).length).toBeGreaterThanOrEqual(MIN_ITEMS);
  });
});

describe("resultado completo: el tono que pidió el dueño", () => {
  const golden = JSON.parse(readFileSync(new URL("../fixtures/nivelacion-golden.json", import.meta.url), "utf8")) as {
    casos: { respuestas: Respuestas }[];
  };
  const todos: Respuestas[] = [
    ...golden.casos.map((c) => c.respuestas),
    BASE,
    con({ E3: "dias-0", E6: [], E7: "no-uso", E8: "tal-cual", E9: "envio", E10: "pego-tal-cual", E11: "no", E15: "nada", E4: { ...NINGUNA, chatgpt: "personal" } }),
  ];

  it("para cada caso: 2 a 3 fortalezas, 2 a 3 mejoras, sin puntajes, sin «perfil» y sin juzgar", () => {
    for (const r of todos) {
      const res = calcularResultado(r);
      expect(res.fortalezas.length).toBeGreaterThanOrEqual(MIN_ITEMS);
      expect(res.fortalezas.length).toBeLessThanOrEqual(MAX_ITEMS);
      expect(res.mejoras.length).toBeGreaterThanOrEqual(MIN_ITEMS);
      expect(res.mejoras.length).toBeLessThanOrEqual(MAX_ITEMS);
      const todo = [res.titular, ...res.significado, ...res.fortalezas, textos(res.mejoras)].join(" ");
      expect(todo).not.toMatch(/perfil|puntaje|puntos?\b|\d+\s*\/\s*\d+|\bmal\b|\bmalo\b|\berror\b|\bfalla\b|deficien/i);
      expect(todo).not.toMatch(/Entusiasta|Cauteloso/); // el perfil de la empresa no se muestra
      expect(todo).not.toMatch(/\b(vos|tenés|querés|usá|hacé|sabés|podés)\b/i); // sin voseo
    }
  });

  it("el titular sigue «Lo bueno de [X] es que [Y].» y es distinto por nivel", () => {
    const titulares = Object.values(TITULAR_NIVEL);
    expect(new Set(titulares).size).toBe(3);
    for (const t of titulares) expect(t).toMatch(/^Lo bueno de .+ es que .+\.$/);
    expect(TITULAR_NIVEL[1]).toBe("Lo bueno de empezar desde cero es que no tienes vicios que corregir.");
  });

  it("el nivel sale del mismo score de siempre y trae 2 o 3 líneas de «qué significa»", () => {
    const inicial = calcularResultado(con({ E3: "dias-0", E6: [], E7: "no-uso" }));
    expect(inicial.nivel).toBe(1);
    expect(inicial.titular).toBe(TITULAR_NIVEL[1]);
    for (const n of [1, 2, 3] as const) {
      const r = calcularResultado(
        n === 1 ? con({ E3: "dias-0", E6: [], E7: "no-uso" })
          : n === 2 ? con({ E3: "dias-3-4", E7: "contexto-ejemplos", E6: ["redactar", "resumir"] })
          : con({ E3: "dias-5", E6: ["redactar", "resumir", "ideas", "datos"], E7: "asistentes-plantillas", E8: "verifico", E9: "reviso-puntos" }),
      );
      expect(r.nivel).toBe(n);
      expect(r.significado.length).toBeGreaterThanOrEqual(2);
      expect(r.significado.length).toBeLessThanOrEqual(3);
    }
  });

  it("es determinista: mismas respuestas, mismo resultado", () => {
    for (const r of todos.slice(0, 10)) expect(calcularResultado(r)).toEqual(calcularResultado(structuredClone(r)));
  });
});
