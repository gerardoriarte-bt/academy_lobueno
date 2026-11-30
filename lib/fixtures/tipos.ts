/** MOCK (V0): tipos del participante de ejemplo. El progreso real llega con S3. */

export type EstadoReto = "completado" | "en-curso" | "disponible" | "bloqueado" | "proximamente";

export type Participante = {
  nombre: string;
  area: string;
  /** retoId -> ids de pasos hechos */
  pasosHechos: Record<string, string[]>;
  retosCompletados: string[];
  retoActual: string | null;
};
