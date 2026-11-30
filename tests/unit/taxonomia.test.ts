import { describe, expect, it } from "vitest";
import {
  AREAS,
  AREA_LABEL,
  CATEGORIAS,
  CATEGORIA_LABEL,
  NIVELES,
  NIVEL_LABEL,
  RECORRIDOS,
  RECORRIDO_LABEL,
  TIPOS_RECURSO,
  TIPO_RECURSO_LABEL,
  aplicaAArea,
} from "@/lib/content/taxonomia";
import { RETOS } from "@/lib/fixtures/retos";

describe("taxonomía", () => {
  it("cada valor tiene etiqueta en español", () => {
    for (const c of CATEGORIAS) expect(CATEGORIA_LABEL[c]).toBeTruthy();
    for (const n of NIVELES) expect(NIVEL_LABEL[n]).toBeTruthy();
    for (const a of AREAS) expect(AREA_LABEL[a]).toBeTruthy();
    for (const r of RECORRIDOS) expect(RECORRIDO_LABEL[r]).toBeTruthy();
    for (const t of TIPOS_RECURSO) expect(TIPO_RECURSO_LABEL[t]).toBeTruthy();
  });

  it("tiene los valores v1 de docs/retos-contenido.md", () => {
    expect(CATEGORIAS).toHaveLength(5);
    expect(NIVELES).toEqual([1, 2, 3]);
    expect(AREAS).toHaveLength(6);
  });

  it("`todas` aplica a cualquier área", () => {
    expect(aplicaAArea(["todas"], "legal")).toBe(true);
    expect(aplicaAArea(["marketing"], "legal")).toBe(false);
  });
});

describe("fixtures de retos", () => {
  it("son 4 retos del tronco común con orden 1..4", () => {
    expect(RETOS.map((r) => r.orden)).toEqual([1, 2, 3, 4]);
  });

  it("los ids de paso son únicos dentro de cada reto y cada paso tiene Deberías ver", () => {
    for (const reto of RETOS) {
      const ids = reto.pasos.map((p) => p.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const p of reto.pasos) expect(p.deberiasVer.length).toBeGreaterThan(0);
    }
  });

  it("antes_de_empezar tiene entre 1 y 4 ítems", () => {
    for (const reto of RETOS) {
      expect(reto.antesDeEmpezar.length).toBeGreaterThanOrEqual(1);
      expect(reto.antesDeEmpezar.length).toBeLessThanOrEqual(4);
    }
  });
});
