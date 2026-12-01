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
    expect(AREAS).toEqual(["marketing", "pm", "comunicaciones", "creativos", "legal"]);
  });

  it("`todas` aplica a cualquier área", () => {
    expect(aplicaAArea(["todas"], "legal")).toBe(true);
    expect(aplicaAArea(["marketing"], "legal")).toBe(false);
  });
});
