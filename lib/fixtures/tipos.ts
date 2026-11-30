import type {
  AreaOTodas,
  Categoria,
  Idioma,
  Nivel,
  Recorrido,
  TipoRecurso,
} from "@/lib/content/taxonomia";

/** MOCK (V0): tipos de los datos de ejemplo. El modelo real llega con S3 (schema Zod). */

export type Recurso = {
  titulo: string;
  tipo: TipoRecurso;
  url: string;
  idioma?: Idioma;
  duracionMin?: number;
};

export type Paso = {
  /** Estable: nunca se reutiliza (I6). */
  id: string;
  titulo: string;
  /** Párrafos. Los términos del glosario van como {{prompt}}. */
  texto: string[];
  videoDescripcion?: string;
  deberiasVer: string;
  recursos?: Recurso[];
};

export type Reto = {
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
  antesDeEmpezar: string[];
  entrega: { instruccion: string; tipo: "imagen" | "link" | "texto" };
  recursos: Recurso[];
  pasos: Paso[];
  siAlgoFalla: { titulo: string; texto: string }[];
  paraIrMasAlla?: string;
};

export type EstadoReto = "completado" | "en-curso" | "disponible" | "bloqueado";

export type Participante = {
  nombre: string;
  area: string;
  /** retoId -> ids de pasos hechos */
  pasosHechos: Record<string, string[]>;
  retosCompletados: string[];
  retoActual: string | null;
};

export type TerminoGlosario = {
  termino: string;
  corta: string;
  larga: string;
};
