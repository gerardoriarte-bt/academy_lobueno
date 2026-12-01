import type { Respuestas } from "./cuestionario.ts";

/**
 * Puntaje de la evaluación inicial v2 (docs/nivelacion.md). FUNCIÓN PURA Y DETERMINÍSTICA (I10): solo
 * mira las respuestas. No lee la fecha, ni el orden en que se respondió, ni la base, ni nada
 * externo. Si cambia una regla o un puntaje, sube `SCORING_VERSION` (I18) y se actualiza el
 * golden set en el mismo commit.
 *
 *   uso      = E3 (0–4) + amplitud E6 (0–3) + E7 (0–4)   → 0 a 11
 *   criterio = E8 (0–3) + E9 (0–3)                       → 0 a 6
 */
export const SCORING_VERSION = "2";

export type Nivel = 1 | 2 | 3;

export type Umbrales = {
  /** nivel 1 si uso ≤ este valor */
  inicialMaxUso: number;
  /** nivel 3 si uso ≥ este valor … */
  avanzadoMinUso: number;
  /** … y criterio ≥ este valor */
  avanzadoMinCriterio: number;
};

export const UMBRALES_V2: Umbrales = { inicialMaxUso: 4, avanzadoMinUso: 8, avanzadoMinCriterio: 4 };

export const E3: Record<string, number> = { "dias-0": 0, "dias-1": 1, "dias-2": 2, "dias-3-4": 3, "dias-5": 4 };
export const E7: Record<string, number> = {
  "no-uso": 0,
  "preguntas-sueltas": 1,
  "contexto-ejemplos": 2,
  "asistentes-plantillas": 3,
  automatizaciones: 4,
};
export const E8: Record<string, number> = { "tal-cual": 0, corrijo: 1, verifico: 2, "justifica-y-verifico": 3 };
export const E9: Record<string, number> = { envio: 0, reescribo: 1, "reviso-puntos": 2, "cita-y-verifico": 3 };
/** E10 no puntúa nivel: alimenta «cuidado de datos» y la regla de perfil de la cuenta personal. */
export const E10: Record<string, number> = { "pego-tal-cual": 0, "pego-empresa": 1, "quito-datos": 2, "reviso-reglas": 3 };
const USOS_E6 = new Set([
  "redactar",
  "resumir",
  "ideas",
  "datos",
  "imagenes-video",
  "asistentes",
  "automatizaciones",
]);

/** Puntos de una respuesta; una id desconocida o ausente puntúa 0. */
export const punto = (tabla: Record<string, number>, id: unknown): number =>
  typeof id === "string" && Object.hasOwn(tabla, id) ? tabla[id] : 0;

/** Amplitud de E6: 0 opciones → 0 · 1–2 → 1 · 3–4 → 2 · 5 o más → 3. Cuenta opciones distintas y válidas. */
export function amplitudE6(e6: unknown): number {
  const n = Array.isArray(e6) ? new Set(e6.filter((x): x is string => typeof x === "string" && USOS_E6.has(x))).size : 0;
  if (n === 0) return 0;
  if (n <= 2) return 1;
  if (n <= 4) return 2;
  return 3;
}

export type ResultadoScore = { nivel: Nivel; uso: number; criterio: number };

export function calcularNivel(
  respuestas: Partial<Respuestas>,
  umbrales: Umbrales = UMBRALES_V2,
): ResultadoScore {
  const uso = punto(E3, respuestas.E3) + amplitudE6(respuestas.E6) + punto(E7, respuestas.E7); // 0–11
  const criterio = punto(E8, respuestas.E8) + punto(E9, respuestas.E9); // 0–6

  let nivel: Nivel;
  if (uso <= umbrales.inicialMaxUso) nivel = 1;
  else if (uso >= umbrales.avanzadoMinUso && criterio >= umbrales.avanzadoMinCriterio) nivel = 3;
  else nivel = 2;
  return { nivel, uso, criterio };
}

export type Perfil = "avanzado" | "entusiasta-sin-red" | "cauteloso" | "inicial";

export const PERFIL_LABEL: Record<Perfil, string> = {
  avanzado: "Avanzado",
  "entusiasta-sin-red": "Entusiasta sin red",
  cauteloso: "Cauteloso",
  inicial: "Inicial",
};
export const PERFILES = Object.keys(PERFIL_LABEL) as Perfil[];

/** ¿Usó alguna herramienta con cuenta personal (E4)? Solo cuenta la fila marcada «personal». */
export function usaCuentaPersonal(e4: unknown): boolean {
  if (!e4 || typeof e4 !== "object" || Array.isArray(e4)) return false;
  return Object.values(e4 as Record<string, unknown>).some((v) => v === "personal");
}

/**
 * Perfil para el reporte de la empresa (NO se le muestra a la persona). Mismas reglas del dueño:
 * «Entusiasta sin red» es uso ≥ 8 con criterio < 4, **o** cualquier persona con cuenta personal en E4 y
 * E10 ≤ 1 (esta segunda regla gana sobre las demás, también sobre «Avanzado»: el riesgo de datos pesa
 * más que el nivel). Si no, Avanzado (uso ≥ 8, criterio ≥ 4), Cauteloso (uso ≤ 7, criterio ≥ 4) o
 * Inicial (uso ≤ 7, criterio < 4).
 */
export function calcularPerfil(respuestas: Partial<Respuestas>, umbrales: Umbrales = UMBRALES_V2): Perfil {
  const { uso, criterio } = calcularNivel(respuestas, umbrales);
  const alto = uso >= umbrales.avanzadoMinUso;
  const criticoOk = criterio >= umbrales.avanzadoMinCriterio;
  if ((alto && !criticoOk) || (usaCuentaPersonal(respuestas.E4) && punto(E10, respuestas.E10) <= 1)) {
    return "entusiasta-sin-red";
  }
  if (alto) return "avanzado";
  return criticoOk ? "cauteloso" : "inicial";
}
