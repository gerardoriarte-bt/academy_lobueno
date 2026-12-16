import { describe, expect, it } from "vitest";
import { coincide, normalizar, palabrasDe, textoBuscable, type RutaBuscable } from "@/lib/content/busqueda";
import type { RetoMeta } from "@/lib/content/tipos";

// Datos sintéticos: la búsqueda no depende del contenido real ni del de los fixtures.
const rutas: RutaBuscable[] = [
  {
    id: "analisis",
    titulo: "Analizar · Legal y documentos",
    descripcion: "Revisa y compara documentos.",
    paraQuien: "Abogados y quien revisa contratos para decidir.",
  },
  { id: "crear", titulo: "Crear · Diseño", descripcion: "Piezas visuales.", paraQuien: "Creativos." },
];

const reto = (id: string, datos: Partial<RetoMeta>): RetoMeta => ({
  id,
  slug: id,
  orden: 1,
  titulo: "Reto de prueba",
  resumen: "Un resumen cualquiera.",
  paraQueSirve: "Para probar.",
  categorias: ["prompts-criterio"],
  nivel: 1,
  areas: ["todas"],
  recorrido: "tronco-comun",
  bloquea: true,
  duracionMin: 30,
  herramientas: [],
  version: 1,
  verificado: "pendiente",
  estado: "borrador",
  antesDeEmpezar: [],
  entrega: { instruccion: "Pega tu resultado.", tipo: "texto" },
  aplicaciones: [],
  materiales: [],
  paraAprenderMas: [],
  caminos: [],
  pasos: [],
  ...datos,
});

const retos = [
  reto("criterio", { titulo: "Tu criterio por escrito", recorrido: "ruta", ruta: "analisis" }),
  reto("tendencias", { titulo: "Análisis de tendencias" }),
  reto("bandeja", { resumen: "Responde un correo difícil.", herramientas: ["Gemini"] }),
  reto("afiche", { titulo: "Un afiche", recorrido: "ruta", ruta: "crear" }),
];
const buscar = (q: string) =>
  retos.filter((r) => coincide(textoBuscable(r, rutas), palabrasDe(q))).map((r) => r.id);

describe("búsqueda del catálogo", () => {
  it("ignora tildes y mayúsculas, en la consulta y en el texto", () => {
    expect(normalizar("Análisis LEGAL")).toBe("analisis legal");
    for (const q of ["analisis", "Análisis", "ANÁLISIS"]) expect(buscar(q), q).toEqual(["tendencias"]);
  });

  it("busca por palabras sueltas, en cualquier orden, y exige todas", () => {
    expect(palabrasDe("  Gemini,  correo ")).toEqual(["gemini", "correo"]);
    expect(buscar("correo gemini")).toEqual(["bandeja"]);
    expect(buscar("gemini correo")).toEqual(["bandeja"]);
    expect(buscar("gemini afiche")).toEqual([]);
  });

  it("encuentra los retos por el título y el público de su ruta, y solo los de esa ruta", () => {
    expect(buscar("legal")).toEqual(["criterio"]);
    expect(buscar("abogados")).toEqual(["criterio"]);
  });

  it("el singular y el plural encuentran lo mismo", () => {
    expect(buscar("contratos")).toEqual(["criterio"]);
    expect(buscar("contrato")).toEqual(["criterio"]);
    expect(buscar("correos")).toEqual(["bandeja"]);
  });

  it("una consulta vacía no filtra", () => {
    expect(buscar("")).toHaveLength(retos.length);
    expect(buscar("   ")).toHaveLength(retos.length);
  });
});
