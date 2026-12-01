import type { RetoMeta } from "../content/tipos.ts";

export type EstadoReto = "completado" | "en-curso" | "disponible" | "bloqueado" | "proximamente";

/** Lo mínimo que necesita saber `lib/unlock` y `lib/progress` de un reto (los tests pasan retos sintéticos). */
export type RetoRef = Pick<RetoMeta, "id" | "slug" | "orden" | "recorrido" | "estado" | "version"> & {
  /** Id de la ruta (solo si `recorrido` es `ruta`, D12). */
  ruta?: string;
  /** `false`: no frena lo siguiente y queda abierto cuando se abre su recorrido (D14). Por defecto, bloquea. */
  bloquea?: boolean;
  /** Pasos en orden de documento; `camino` solo en los que viven dentro de un `<Camino>` (D13). */
  pasos: { id: string; camino?: string }[];
  /** Caminos del reto (vacío o ausente = sin caminos). */
  caminos?: { id: string }[];
};

export type InfoReto = {
  estado: EstadoReto;
  /** Reto que hay que entregar para abrir este (solo si está bloqueado). */
  previo?: RetoRef;
};
