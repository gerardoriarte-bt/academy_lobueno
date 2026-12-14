import type {
  Area,
  AreaOTodas,
  Camino,
  Categoria,
  Equipo,
  Idioma,
  Nivel,
  Recorrido,
  TipoRecurso,
} from "./taxonomia.ts";

/** Recurso de apoyo: material, lectura o `<Recurso>` dentro de un paso. */
export type Recurso = {
  titulo: string;
  tipo: TipoRecurso;
  url: string;
  idioma?: Idioma;
  duracionMin?: number;
  /** Solo en `materiales`: cómo se usa en el reto. */
  paraQue?: string;
  requiereCodigo?: boolean;
};

/**
 * `borrador` = `verificado: pendiente` («Próximamente»): no se abre. El nombre se conserva por los
 * consumidores de S3–S5; la fuente de verdad es `verificado` (D12, guía de entrega §3).
 */
export type EstadoPublicacion = "publicado" | "borrador";

export type TipoEntrega = "imagen" | "link" | "texto";

export type CaminoReto = { id: Camino; titulo: string; requisitos: string[] };

export type PreguntaImpacto = { texto: string; tipo: "numero" | "texto" };

/** Paso en orden de documento; `camino` solo si vive dentro de un `<Camino>`. */
export type PasoMeta = { id: string; titulo: string; camino?: Camino };

/** Metadatos del reto: serializables, sirven al catálogo, al inicio y a las tarjetas. */
export type RetoMeta = {
  /** Estable, nunca cambia. Coincide con el slug del archivo (D8). */
  id: string;
  slug: string;
  orden: number;
  titulo: string;
  resumen: string;
  paraQueSirve: string;
  /** «La idea detrás»: 150 a 700 caracteres; opcional. */
  ideaClave?: string;
  /** La primera es la principal (D12). */
  categorias: Categoria[];
  nivel: Nivel;
  areas: AreaOTodas[];
  recorrido: Recorrido;
  /** Id de `content/rutas.yml`; solo si `recorrido` es `ruta`. */
  ruta?: string;
  /** `false`: el reto no frena lo siguiente (D14). */
  bloquea: boolean;
  requiereEquipo?: Equipo;
  duracionMin: number;
  herramientas: string[];
  version: number;
  /** `pendiente` o la fecha AAAA-MM-DD en que se probó en la cuenta real. */
  verificado: string;
  estado: EstadoPublicacion;
  /**
   * D18: el superadmin lo verificó en la plataforma (la última acción registrada es «verificar»). Lo pone
   * `lib/verificacion` en cada pedido; el MDX nunca lo trae. `version` es la que se verificó (I31).
   */
  verificacionPlataforma?: { fecha: string; version: number };
  antesDeEmpezar: string[];
  entrega: { instruccion: string; tipo: TipoEntrega; pregunta?: PreguntaImpacto };
  aplicaciones: { area: Area; ejemplo: string }[];
  materiales: Recurso[];
  paraAprenderMas: Recurso[];
  caminos: CaminoReto[];
  /** Todos los pasos en orden de documento, comunes y de cada camino (el progreso se ancla a estos ids, I6). */
  pasos: PasoMeta[];
};

/** Reto completo cargado desde MDX: metadatos + el cuerpo MDX de cada bloque. */
export type Reto = Omit<RetoMeta, "pasos"> & {
  pasos: (PasoMeta & { fuente: string })[];
  siAlgoFallaFuente?: string;
  paraIrMasAllaFuente?: string;
};

export type Ruta = {
  id: string;
  titulo: string;
  descripcion: string;
  paraQuien: string;
  /** Áreas para las que se recomienda (no limita, D12). */
  areas: Area[];
};

/** Atajo (S2b: solo schema y loader; sin UI todavía). */
export type Atajo = {
  id: string;
  slug: string;
  titulo: string;
  resumen: string;
  paraQueSirve: string;
  /** «La idea detrás»: 150 a 700 caracteres; opcional. */
  ideaClave?: string;
  categorias: Categoria[];
  areas: AreaOTodas[];
  duracionMin: number;
  herramientas: string[];
  version: number;
  verificado: string;
  estado: EstadoPublicacion;
  aplicaciones: { area: Area; ejemplo: string }[];
  materiales: Recurso[];
  paraAprenderMas: Recurso[];
  pasos: { id: string; titulo: string; fuente: string }[];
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

/** Aviso: no frena el build, pero `content:check` lo muestra. */
export type AvisoContenido = { archivo: string; mensaje: string };

export function aMeta(reto: Reto): RetoMeta {
  return {
    ...reto,
    pasos: reto.pasos.map(({ id, titulo, camino }) => (camino ? { id, titulo, camino } : { id, titulo })),
  };
}

/** Ruta que todavía no tiene retos reales (`content/plan.yml`): no se publica en el catálogo ni en `/mapa`. */
export type RutaPlaneada = { id: string; titulo: string; paraQuien: string; areas: Area[] };

/** Idea o hueco por desarrollar (`content/plan.yml`). `ruta: atajos` = atajo (sin nivel). */
export type IdeaPlan = {
  id: string;
  titulo: string;
  ruta: string;
  nivel?: Nivel;
  areas: AreaOTodas[];
  estado: "idea" | "en-escritura";
  prioridad: number;
  nota?: string;
};

export type Plan = { rutasPlaneadas: RutaPlaneada[]; ideas: IdeaPlan[] };
