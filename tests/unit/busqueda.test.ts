import { describe, expect, it } from "vitest";
import { coincide, normalizar, palabrasDe, textoBuscable } from "@/lib/content/busqueda";
import { getRetos, getRutas } from "@/lib/content/retos";
import { aMeta } from "@/lib/content/tipos";

const rutas = getRutas();
const retos = getRetos().map(aMeta);
const buscar = (q: string) => retos.filter((r) => coincide(textoBuscable(r, rutas), palabrasDe(q)));

describe("búsqueda del catálogo", () => {
  it("ignora tildes y mayúsculas", () => {
    expect(normalizar("Análisis LEGAL")).toBe("analisis legal");
    expect(buscar("analisis").length).toBe(buscar("Análisis").length);
    expect(buscar("analisis").length).toBeGreaterThan(0);
  });

  it("busca por palabras sueltas, en cualquier orden", () => {
    expect(palabrasDe("  Gemini,  correo ")).toEqual(["gemini", "correo"]);
    expect(buscar("correo gemini").map((r) => r.id)).toEqual(buscar("gemini correo").map((r) => r.id));
  });

  it("encuentra los retos de la rama legal por el título y el público de la ruta", () => {
    expect(buscar("legal").length).toBeGreaterThan(0);
    expect(buscar("abogados").length).toBeGreaterThan(0);
    expect(buscar("contratos").length).toBeGreaterThan(0);
  });

  it("una consulta vacía no filtra", () => {
    expect(buscar("   ").length).toBe(retos.length);
  });
});
