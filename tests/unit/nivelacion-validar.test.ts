import { describe, expect, it } from "vitest";
import { MAX_TEXTO_P10, validarRespuestas } from "../../lib/nivelacion/cuestionario.ts";

const ok = {
  P1: "marketing",
  P2: "diario",
  P3: ["redactar", "resumir"],
  P4: "verifico",
  P5: "seguido",
  P6: "tutorial",
  P7: "reviso-puntos",
  P8: "4",
  P9: "nada",
};

describe("validarRespuestas", () => {
  it("acepta una encuesta completa; P3 y P10 pueden faltar", () => {
    expect(validarRespuestas(ok)).toEqual({ ok: true, respuestas: ok });
    const sinP3 = { ...ok } as Record<string, unknown>;
    delete sinP3.P3;
    expect(validarRespuestas(sinP3)).toEqual({ ok: true, respuestas: { ...ok, P3: [] } });
  });

  it("falta una pregunta obligatoria → error, para cada una de las obligatorias", () => {
    for (const id of ["P1", "P2", "P4", "P5", "P6", "P7", "P8", "P9"]) {
      const r = { ...ok } as Record<string, unknown>;
      delete r[id];
      expect(validarRespuestas(r).ok, id).toBe(false);
    }
  });

  it("rechaza ids que no son opciones, claves desconocidas y tipos raros", () => {
    expect(validarRespuestas({ ...ok, P2: "mil-veces" }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, P8: "6" }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, P3: ["redactar", "inventada"] }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, P3: "redactar" }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, P2: ["diario"] }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, P11: "x" }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, nivel: 3 }).ok).toBe(false);
    expect(validarRespuestas({ ...ok, P10: 5 }).ok).toBe(false);
    for (const raro of [null, undefined, "x", 3, []]) expect(validarRespuestas(raro).ok).toBe(false);
  });

  it("P10: se recorta, se omite si queda vacía y tiene tope", () => {
    expect(validarRespuestas({ ...ok, P10: "  Resumir actas  " })).toMatchObject({ ok: true, respuestas: { P10: "Resumir actas" } });
    const vacia = validarRespuestas({ ...ok, P10: "   " });
    expect(vacia.ok && "P10" in vacia.respuestas).toBe(false);
    expect(validarRespuestas({ ...ok, P10: "a".repeat(MAX_TEXTO_P10) }).ok).toBe(true);
    expect(validarRespuestas({ ...ok, P10: "a".repeat(MAX_TEXTO_P10 + 1) }).ok).toBe(false);
  });

  it("P3 sin repetidos", () => {
    const r = validarRespuestas({ ...ok, P3: ["redactar", "redactar", "resumir"] });
    expect(r.ok && r.respuestas.P3).toEqual(["redactar", "resumir"]);
  });
});
