import type { Respuestas } from "./cuestionario.ts";
import { calcularNivel, E10, E3, punto, usaCuentaPersonal, type Umbrales, UMBRALES_V2 } from "./score.ts";

/**
 * Indicadores de UNA toma (CAMBIOS.md §4), calculados de forma pura desde las respuestas crudas:
 * así se recalculan igual cuando cambie un umbral o el scoring (I18). Nada de esto se guarda.
 */

/** E12 en orden: la mediana es sobre este orden. */
export const AHORRO_ORDEN = ["nada", "menos-1h", "1-3h", "3-5h", "mas-5h"] as const;

export type Indicadores = {
  /** E3 de 3 días o más. */
  usoSemanal: boolean;
  /** E7 (id) para la distribución de profundidad. */
  profundidad: string | null;
  /** Al menos una herramienta con cuenta personal en E4. */
  cuentaPersonal: boolean;
  /** E10 de 2 o más. */
  cuidadoDatos: boolean;
  /** E11 = «Sí». */
  conoceReglas: boolean;
  /** Posición de E12 en `AHORRO_ORDEN` (0–4), o null si no hay respuesta válida. */
  ahorro: number | null;
  entorno: string | null;
  tiempoAprender: string | null;
};

const idONulo = (x: unknown): string | null => (typeof x === "string" && x ? x : null);

export function calcularIndicadores(r: Partial<Respuestas>): Indicadores {
  const ahorro = (AHORRO_ORDEN as readonly string[]).indexOf(r.E12 as string);
  return {
    usoSemanal: punto(E3, r.E3) >= 3,
    profundidad: idONulo(r.E7),
    cuentaPersonal: usaCuentaPersonal(r.E4),
    cuidadoDatos: punto(E10, r.E10) >= 2,
    conoceReglas: r.E11 === "si",
    ahorro: ahorro >= 0 ? ahorro : null,
    entorno: idONulo(r.E13),
    tiempoAprender: idONulo(r.E15),
  };
}

/** Mediana de posiciones ordinales; con cantidad par toma la inferior (así siempre es una opción real). */
export function medianaOrdinal(valores: number[]): number | null {
  if (valores.length === 0) return null;
  const orden = [...valores].sort((a, b) => a - b);
  return orden[Math.floor((orden.length - 1) / 2)];
}

/**
 * Δ entre dos tomas de la MISMA persona (TODO: las tomas 2 y 3 están fuera del piloto; esto queda
 * lista y probada). Siempre recalcula AMBAS desde las respuestas crudas con los mismos umbrales (I18):
 * una persona sin cambios reales da 0 aunque se haya movido un umbral entre una toma y otra.
 * Positivo = mejoró; en `cuentaPersonal` positivo = pasó a usar cuenta personal (empeoró).
 */
export type DeltaToma = { nivel: number; usoSemanal: number; cuentaPersonal: number; ahorro: number | null };

export function calcularDelta(
  antes: Partial<Respuestas>,
  despues: Partial<Respuestas>,
  umbrales: Umbrales = UMBRALES_V2,
): DeltaToma {
  const a = calcularIndicadores(antes);
  const d = calcularIndicadores(despues);
  const n = (b: boolean) => (b ? 1 : 0);
  return {
    nivel: calcularNivel(despues, umbrales).nivel - calcularNivel(antes, umbrales).nivel,
    usoSemanal: n(d.usoSemanal) - n(a.usoSemanal),
    cuentaPersonal: n(d.cuentaPersonal) - n(a.cuentaPersonal),
    ahorro: a.ahorro === null || d.ahorro === null ? null : d.ahorro - a.ahorro,
  };
}
