import type { AreaOTodas, Categoria, Idioma, Nivel, Recorrido, TipoRecurso } from "./taxonomia.ts";

/** Recurso de apoyo (frontmatter `recursos` o `<Recurso>` dentro de un paso). */
export type Recurso = {
  titulo: string;
  tipo: TipoRecurso;
  url: string;
  idioma?: Idioma;
  duracionMin?: number;
};

export type EstadoPublicacion = "publicado" | "borrador";

export type TipoEntrega = "imagen" | "link" | "texto";

/** Metadatos del reto: serializables, sirven al catálogo, al inicio y a las tarjetas. */
export type RetoMeta = {
  /** Estable, nunca cambia. Coincide con el slug del archivo (D8). */
  id: string;
  slug: string;
  orden: number;
  titulo: string;
  resumen: string;
  paraQueSirve: string;
  categoria: Categoria;
  nivel: Nivel;
  areas: AreaOTodas[];
  recorrido: Recorrido;
  duracionMin: number;
  herramientas: string[];
  version: number;
  /** `borrador` se muestra como «Próximamente» y no se puede abrir (E4). */
  estado: EstadoPublicacion;
  antesDeEmpezar: string[];
  entrega: { instruccion: string; tipo: TipoEntrega };
  recursos: Recurso[];
  /** Ids y títulos de los pasos, en orden (el progreso se ancla a estos ids, I6). */
  pasos: { id: string; titulo: string }[];
};

/** Reto completo cargado desde MDX: metadatos + el cuerpo MDX de cada bloque. */
export type Reto = Omit<RetoMeta, "pasos"> & {
  pasos: { id: string; titulo: string; fuente: string }[];
  siAlgoFallaFuente?: string;
  paraIrMasAllaFuente?: string;
};

export type TerminoGlosario = {
  termino: string;
  corta: string;
  larga: string;
};

export type Glosario = Record<string, TerminoGlosario>;

export type ErrorContenido = {
  archivo: string;
  /** `schema` = I8 (estructura); `link` = I9 (enlaces internos). */
  tipo: "schema" | "link";
  mensaje: string;
};

export function aMeta(reto: Reto): RetoMeta {
  return { ...reto, pasos: reto.pasos.map(({ id, titulo }) => ({ id, titulo })) };
}
