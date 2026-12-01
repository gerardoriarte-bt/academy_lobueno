import type { Respuestas } from "./cuestionario.ts";

/**
 * Scoring de la nivelación (docs/nivelacion.md §4). FUNCIÓN PURA Y DETERMINÍSTICA (I10): solo
 * mira las respuestas. No lee la fecha, ni el orden en que se respondió, ni la base, ni nada
 * externo. Si cambia una regla o un puntaje, sube `SCORING_VERSION` (I18) y se actualiza el
 * golden set en el mismo commit.
 */
export const SCORING_VERSION = "1";

export type Nivel = 1 | 2 | 3;

export type Umbrales = {
  /** nivel 1 si uso ≤ este valor */
  inicialMaxUso: number;
  /** nivel 3 si uso ≥ este valor … */
  avanzadoMinUso: number;
  /** … y criterio ≥ este valor */
  avanzadoMinCriterio: number;
};

export const UMBRALES_V1: Umbrales = { inicialMaxUso: 4, avanzadoMinUso: 9, avanzadoMinCriterio: 4 };

const P2: Record<string, number> = { nunca: 0, "alguna-vez": 1, mensual: 2, semanal: 3, diario: 4 };
const P4: Record<string, number> = { "tal-cual": 0, corrijo: 1, verifico: 2, "justifica-y-verifico": 3 };
const P5: Record<string, number> = { no: 0, "una-vez": 1, seguido: 2 };
const P6: Record<string, number> = { "no-se-que-es": 0, "sabe-pero-no": 1, tutorial: 2, propias: 3 };
const P7: Record<string, number> = { envio: 0, reescribo: 1, "reviso-puntos": 2, "cita-y-verifico": 3 };
const USOS_P3 = new Set(["redactar", "resumir", "ideas", "datos", "imagenes", "automatizar", "programar"]);

const punto = (tabla: Record<string, number>, id: unknown): number =>
  typeof id === "string" && Object.hasOwn(tabla, id) ? tabla[id] : 0;

/** Amplitud de P3: 0 opciones → 0 · 1–2 → 1 · 3–4 → 2 · 5 o más → 3. Cuenta opciones distintas y válidas. */
export function amplitudP3(p3: unknown): number {
  const n = Array.isArray(p3) ? new Set(p3.filter((x): x is string => typeof x === "string" && USOS_P3.has(x))).size : 0;
  if (n === 0) return 0;
  if (n <= 2) return 1;
  if (n <= 4) return 2;
  return 3;
}

export type ResultadoScore = { nivel: Nivel; uso: number; criterio: number };

export function calcularNivel(
  respuestas: Partial<Respuestas>,
  umbrales: Umbrales = UMBRALES_V1,
): ResultadoScore {
  const uso =
    punto(P2, respuestas.P2) + amplitudP3(respuestas.P3) + punto(P5, respuestas.P5) + punto(P6, respuestas.P6); // 0–12
  const criterio = punto(P4, respuestas.P4) + punto(P7, respuestas.P7); // 0–6

  let nivel: Nivel;
  if (uso <= umbrales.inicialMaxUso) nivel = 1;
  else if (uso >= umbrales.avanzadoMinUso && criterio >= umbrales.avanzadoMinCriterio) nivel = 3;
  else nivel = 2;
  return { nivel, uso, criterio };
}
