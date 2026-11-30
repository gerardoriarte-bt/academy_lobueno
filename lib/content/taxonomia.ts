/**
 * Única fuente de la taxonomía (docs/retos-contenido.md §1).
 * El schema Zod (S3) y los filtros del catálogo leen de aquí.
 * Agregar una categoría = editar este archivo.
 */

export const CATEGORIAS = [
  "prompts-criterio",
  "asistentes",
  "automatizacion",
  "documentos-analisis",
  "contenido-creatividad",
] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export const CATEGORIA_LABEL: Record<Categoria, string> = {
  "prompts-criterio": "Prompts y criterio",
  asistentes: "Asistentes",
  automatizacion: "Automatización",
  "documentos-analisis": "Documentos y análisis",
  "contenido-creatividad": "Contenido y creatividad",
};

export const NIVELES = [1, 2, 3] as const;
export type Nivel = (typeof NIVELES)[number];

export const NIVEL_LABEL: Record<Nivel, string> = {
  1: "Inicial",
  2: "Intermedio",
  3: "Avanzado",
};

export const AREAS = [
  "marketing",
  "pm",
  "comunicaciones",
  "creativos",
  "legal",
  "arquitectura",
] as const;
export type Area = (typeof AREAS)[number];
/** En el frontmatter `areas` es `todas` o una lista de áreas. */
export type AreaOTodas = Area | "todas";

export const AREA_LABEL: Record<AreaOTodas, string> = {
  todas: "Todas las áreas",
  marketing: "Marketing",
  pm: "Project management",
  comunicaciones: "Comunicaciones",
  creativos: "Creativos",
  legal: "Legal",
  arquitectura: "Arquitectura",
};

export const RECORRIDOS = ["tronco-comun", "area"] as const;
export type Recorrido = (typeof RECORRIDOS)[number];

export const RECORRIDO_LABEL: Record<Recorrido, string> = {
  "tronco-comun": "Tronco común",
  area: "Rama por área",
};

export const TIPOS_RECURSO = [
  "guia",
  "video",
  "plantilla",
  "documento",
  "herramienta",
  "externo",
] as const;
export type TipoRecurso = (typeof TIPOS_RECURSO)[number];

export const TIPO_RECURSO_LABEL: Record<TipoRecurso, string> = {
  guia: "Guía",
  video: "Video",
  plantilla: "Plantilla",
  documento: "Documento",
  herramienta: "Herramienta",
  externo: "Enlace externo",
};

export const IDIOMAS = ["es", "en"] as const;
export type Idioma = (typeof IDIOMAS)[number];
export const IDIOMA_LABEL: Record<Idioma, string> = { es: "Español", en: "Inglés" };

/** ¿El reto aplica a esta área? `todas` aplica a cualquiera. */
export function aplicaAArea(areas: readonly AreaOTodas[], area: Area): boolean {
  return areas.includes("todas") || areas.includes(area);
}
