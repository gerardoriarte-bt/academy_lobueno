import type { RetoRef } from "../unlock/tipos.ts";

/**
 * Parte PURA de los caminos (D13, I26): sin base de datos, para poder usarla también en el cliente.
 * Un reto con caminos tiene pasos comunes y pasos de cada camino; el reto se completa con los
 * comunes MÁS los del camino elegido.
 */

/** Los pasos que cuentan para esta persona: los comunes y los del camino elegido. */
export function pasosEfectivos<P extends { camino?: string }>(pasos: P[], camino: string | null | undefined): P[] {
  return pasos.filter((p) => !p.camino || p.camino === camino);
}

export type Avance = { hechos: number; total: number; completo: boolean };

/**
 * Avance del reto con el camino elegido (I26). `completo` exige elegir camino (si el reto tiene
 * caminos) y haber hecho todos los pasos comunes y todos los de ese camino.
 */
export function avanceDelReto(
  reto: Pick<RetoRef, "pasos" | "caminos">,
  camino: string | null | undefined,
  hechos: Iterable<string>,
): Avance {
  const hechosSet = new Set(hechos);
  const efectivos = pasosEfectivos(reto.pasos, camino);
  const n = efectivos.filter((p) => hechosSet.has(p.id)).length;
  const faltaElegir = (reto.caminos?.length ?? 0) > 0 && !camino;
  return { hechos: n, total: efectivos.length, completo: !faltaElegir && efectivos.length > 0 && n === efectivos.length };
}
