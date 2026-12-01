import type { RetoMeta } from "../content/tipos.ts";

export type EstadoReto = "completado" | "en-curso" | "disponible" | "bloqueado" | "proximamente";

/** Lo mínimo que necesita saber `lib/unlock` y `lib/progress` de un reto (los tests pasan retos sintéticos). */
export type RetoRef = Pick<RetoMeta, "id" | "slug" | "orden" | "recorrido" | "estado" | "version"> & {
  pasos: { id: string }[];
};

export type InfoReto = {
  estado: EstadoReto;
  /** Reto que hay que entregar para abrir este (solo si está bloqueado). */
  previo?: RetoRef;
};
