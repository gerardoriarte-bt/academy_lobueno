import { describe, expect, it } from "vitest";
import { MAX_TEXTO, validarRespuestas } from "../../lib/nivelacion/cuestionario.ts";

const ok = {
  E1: "marketing",
  E2: "no",
  E3: "dias-3-4",
  E4: { gemini: "empresa", chatgpt: "personal", claude: "no", copilot: "no", otra: "no" },
  E6: ["redactar", "resumir"],
  E7: "contexto-ejemplos",
  E8: "verifico",
  E9: "reviso-puntos",
  E10: "quito-datos",
  E11: "si",
  E12: "1-3h",
  E13: "fomenta",
  E14: "nada",
  E15: "1h",
  E17: "tal-vez",
};

describe("validarRespuestas", () => {
  it("acepta una evaluación completa; E5, E6 y E16 pueden faltar", () => {
    expect(validarRespuestas(ok)).toEqual({ ok: true, respuestas: ok });
    const sinE6 = { ...ok } as Record<string, unknown>;
    delete sinE6.E6;
    expect(validarRespuestas(sinE6)).toEqual({ ok: true, respuestas: { ...ok, E6: [] } });
  });

  it("falta una pregunta obligatoria → error, para cada una de las obligatorias", () => {
    for (const id of ["E1", "E2", "E3", "E4", "E7", "E8", "E9", "E10", "E11", "E12", "E13", "E14", "E15", "E17"]) {
      const r = { ...ok } as Record<string, unknown>;
      delete r[id];
      expect(validarRespuestas(r).ok, id).toBe(false);
    }
  });

  it("E4: faltan filas, sobran herramientas o la cuenta no existe → error", () => {
    const sinFila = { ...ok.E4 } as Record<string, string>;
    delete sinFila.copilot;
    expect(validarRespuestas({ ...ok, E4: sinFila }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, E4: { ...ok.E4, perplexity: "empresa" } }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, E4: { ...ok.E4, gemini: "mia" } }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, E4: { ...ok.E4, gemini: ["empresa"] } }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, E4: "empresa" }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, E4: [] }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, E4: JSON.parse('{"__proto__":"x"}') }).ok).toBe(false);
  });

  it("rechaza ids que no son opciones, claves desconocidas y tipos raros", () => {
    expect(validarRespuestas({ ...ok, E3: "mil-veces" }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, E10: "pego-tal-cual-ya" }).ok).toBe(false);
    // una opción válida de OTRA pregunta no vale
    expect(validarRespuestas({ ...ok, E3: "no-uso" }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, E6: ["redactar", "inventada"] }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, E6: "redactar" }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, E3: ["dias-1"] }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, E18: "x" }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, P1: "marketing" }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, nivel: 3 }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, E16: 5 }).ok).toBe(false);
    for (const raro of [null, undefined, "x", 3, []]) expect(validarRespuestas(raro).ok).toBe(false);
  });

  it("E5 y E16: se recortan, se omiten si quedan vacías y tienen tope", () => {
    expect(validarRespuestas({ ...ok, E16: "  Resumir actas  " })).toMatchObject({ ok: true, respuestas: { E16: "Resumir actas" } });
    const vacia = validarRespuestas({ ...ok, E5: "   " });
    expect(vacia.ok && "E5" in vacia.respuestas).toBe(false);
    expect(validarRespuestas({ ...ok, E5: "a".repeat(MAX_TEXTO) }).ok).toBe(true);
    expect(validarRespuestas({ ...ok, E5: "a".repeat(MAX_TEXTO + 1) }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, E16: "a".repeat(MAX_TEXTO + 1) }).ok).toBe(false);
  });

  it("E6 sin repetidos", () => {
    const r = validarRespuestas({ ...ok, E6: ["redactar", "redactar", "resumir"] });
    expect(r.ok && r.respuestas.E6).toEqual(["redactar", "resumir"]);
  });
});
