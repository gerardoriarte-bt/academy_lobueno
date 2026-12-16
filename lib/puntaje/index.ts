/**
 * Puntaje de Nivel IA y de Compromiso (S10, D20). TODO ES PURO Y DETERMINÍSTICO (I36): solo mira los
 * datos que recibe (respuestas de la nivelación, entregas, eventos y la hora `ahora` que pasa quien
 * llama). No lee la base, ni el reloj, ni nada externo, así el tablero se recalcula igual desde
 * eventos + tablas de dominio (I12). Si cambia una regla o un peso, sube `PUNTAJE_VERSION`.
 *
 * Dos ejes separados a propósito (dueño, 2026-12-16): el tiempo y las sesiones miden compromiso, no
 * comprensión. Nunca suman ni restan puntos de Nivel IA (I37).
 */
import type { Nivel } from "../content/taxonomia.ts";

export const PUNTAJE_VERSION = "1";

// ---------- Eje 1 · Nivel IA (0 a 1.000) ----------

export const NIVEL_IA_MAX = 1000;
/** La base de la nivelación ocupa de 0 a 300. */
export const BASE_MAX = 300;
/** Rangos de `calcularNivel` (lib/nivelacion/score.ts, scoring v2). */
export const USO_MAX = 11;
export const CRITERIO_MAX = 6;
export const PESO_USO = 0.6;
export const PESO_CRITERIO = 0.4;
/** Puntos por reto completado según su nivel, antes del factor de calidad. */
export const PUNTOS_POR_NIVEL: Record<Nivel, number> = { 1: 20, 2: 40, 3: 60 };

const acotar = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

/**
 * Base de la nivelación (0–300) desde `uso` (0–11) y `criterio` (0–6). Quien llama los recalcula desde
 * las respuestas crudas con el scoring vigente (I18), no usa lo guardado en la fila.
 */
export function baseDeNivelacion(r: { uso: number; criterio: number }): number {
  const uso = acotar(r.uso, 0, USO_MAX) / USO_MAX;
  const criterio = acotar(r.criterio, 0, CRITERIO_MAX) / CRITERIO_MAX;
  return Math.round(BASE_MAX * (PESO_USO * uso + PESO_CRITERIO * criterio));
}

export type EstadoEntrega = "enviada" | "aprobada" | "ajuste_pedido";

/** Factor por la revisión de la entrega más reciente del reto. */
export const FACTOR_REVISION: Record<EstadoEntrega, number> = { aprobada: 1, enviada: 0.75, ajuste_pedido: 0.5 };

/**
 * Factor de calidad (0,5 a 1,0). Hoy sale de la revisión de la entrega más reciente. Cuando exista el
 * quiz del reto, `quiz` (0–1, aciertos) pesa la mitad: 0,5 × revisión + 0,5 × (0,5 + 0,5 × quiz).
 */
export function factorCalidad(e: { estado: EstadoEntrega; quiz?: number | null }): number {
  const revision = FACTOR_REVISION[e.estado];
  if (e.quiz == null || !Number.isFinite(e.quiz)) return revision;
  return 0.5 * revision + 0.5 * (0.5 + 0.5 * acotar(e.quiz, 0, 1));
}

export type EntregaPuntaje = { retoId: string; estado: EstadoEntrega; creadaEn: Date; quiz?: number | null };

/** Solo cuenta la entrega más reciente de cada reto: un reenvío reemplaza la nota, no la suma dos veces. */
export function ultimaPorReto(entregas: EntregaPuntaje[]): Map<string, EntregaPuntaje> {
  const m = new Map<string, EntregaPuntaje>();
  for (const e of entregas) {
    const previa = m.get(e.retoId);
    if (!previa || e.creadaEn.getTime() > previa.creadaEn.getTime()) m.set(e.retoId, e);
  }
  return m;
}

export type ResultadoNivelIA = {
  base: number;
  /** Puntos ganados con retos (ya con el factor de calidad), antes del tope. */
  ganado: number;
  total: number;
  retosCompletados: number;
  /** Promedio del factor de calidad de los retos completados; nulo sin retos. */
  calidadPromedio: number | null;
};

/**
 * Nivel IA = base + Σ (puntos del nivel del reto × factor de calidad), con tope en 1.000. Un reto que
 * ya no está en el catálogo vigente no suma (no se sabe su nivel).
 */
export function calcularNivelIA(
  base: number,
  entregas: EntregaPuntaje[],
  nivelDeReto: (retoId: string) => Nivel | undefined,
): ResultadoNivelIA {
  let ganado = 0;
  let suma = 0;
  let n = 0;
  for (const e of ultimaPorReto(entregas).values()) {
    const nivel = nivelDeReto(e.retoId);
    if (!nivel) continue;
    const f = factorCalidad(e);
    ganado += PUNTOS_POR_NIVEL[nivel] * f;
    suma += f;
    n++;
  }
  ganado = Math.round(ganado);
  return {
    base,
    ganado,
    total: Math.min(NIVEL_IA_MAX, base + ganado),
    retosCompletados: n,
    calidadPromedio: n ? Math.round((suma / n) * 100) / 100 : null,
  };
}

// ---------- Eje 2 · Compromiso (0 a 100) ----------

export const VENTANA_DIAS = 28;
/** Metas de la ventana de 4 semanas: 3 días activos, 1 reto y 2 sesiones por semana. */
export const META_DIAS_ACTIVOS = 12;
export const META_RETOS = 4;
export const META_SESIONES = 8;
export const PESO_DIAS = 40;
export const PESO_RITMO = 40;
export const PESO_SESIONES = 20;
/** Una pausa de más de 30 minutos entre eventos abre una sesión nueva. */
export const CORTE_SESION_MS = 30 * 60 * 1000;
const DIA_MS = 24 * 60 * 60 * 1000;
/** Bogotá es UTC−5 todo el año (D6). */
const BOGOTA_MS = 5 * 60 * 60 * 1000;

/** Día calendario de Bogotá (D6), como `AAAA-MM-DD`. */
export function diaBogota(d: Date): string {
  return new Date(d.getTime() - BOGOTA_MS).toISOString().slice(0, 10);
}

/**
 * Sesiones a partir de la actividad: la sesión de la app dura varios días, así que contar `login`
 * subestima. Cuenta un grupo de eventos separado del anterior por más de 30 minutos.
 */
export function contarSesiones(fechas: Date[]): number {
  const t = fechas.map((f) => f.getTime()).sort((a, b) => a - b);
  let n = 0;
  for (let i = 0; i < t.length; i++) if (i === 0 || t[i] - t[i - 1] > CORTE_SESION_MS) n++;
  return n;
}

export type ResultadoCompromiso = {
  total: number;
  diasActivos: number;
  retosEnVentana: number;
  sesiones: number;
};

/**
 * Compromiso de las últimas 4 semanas hasta `ahora`: días activos (40), retos entregados (40) y sesiones
 * (20), cada componente con tope en su meta. `eventos` son las fechas de TODOS los eventos de la persona
 * salvo `login` (los toques de la app); `entregas` las fechas de sus entregas, contando un reto una vez.
 */
export function calcularCompromiso(
  eventos: Date[],
  entregas: { retoId: string; creadaEn: Date }[],
  ahora: Date,
): ResultadoCompromiso {
  const desde = ahora.getTime() - VENTANA_DIAS * DIA_MS;
  const dentro = (d: Date) => d.getTime() > desde && d.getTime() <= ahora.getTime();
  const ev = eventos.filter(dentro);
  const diasActivos = new Set(ev.map(diaBogota)).size;
  const retosEnVentana = new Set(entregas.filter((e) => dentro(e.creadaEn)).map((e) => e.retoId)).size;
  const sesiones = contarSesiones(ev);
  const total = Math.round(
    PESO_DIAS * Math.min(1, diasActivos / META_DIAS_ACTIVOS) +
      PESO_RITMO * Math.min(1, retosEnVentana / META_RETOS) +
      PESO_SESIONES * Math.min(1, sesiones / META_SESIONES),
  );
  return { total, diasActivos, retosEnVentana, sesiones };
}

// ---------- Tiempo por reto (alerta, no puntaje) ----------

/** Pausa máxima que cuenta como trabajo: el reto se hace en Gemini o n8n, fuera de la plataforma. */
export const TOPE_PAUSA_MS = 30 * 60 * 1000;
export const UMBRAL_MUY_RAPIDO = 0.3;
export const UMBRAL_LE_COSTO = 2;

/**
 * Tiempo dedicado a un reto (minutos): suma de las pausas entre sus eventos, desde el primero hasta la
 * entrega, cada pausa con tope de 30 minutos. Es una estimación: la plataforma no ve el trabajo en Gemini.
 */
export function tiempoDelReto(fechas: Date[], hasta?: Date): number {
  const t = fechas
    .map((f) => f.getTime())
    .filter((x) => hasta === undefined || x <= hasta.getTime())
    .sort((a, b) => a - b);
  let ms = 0;
  for (let i = 1; i < t.length; i++) ms += Math.min(TOPE_PAUSA_MS, t[i] - t[i - 1]);
  return Math.round(ms / 60000);
}

export type AlertaTiempo = "muy_rapido" | "normal" | "le_costo";

/** Menos del 30 % del estimado: revisar la entrega. Más del 200 %: le costó. */
export function alertaTiempo(minutos: number, estimadoMin: number): AlertaTiempo {
  if (estimadoMin <= 0) return "normal";
  const r = minutos / estimadoMin;
  if (r < UMBRAL_MUY_RAPIDO) return "muy_rapido";
  if (r > UMBRAL_LE_COSTO) return "le_costo";
  return "normal";
}

// ---------- Matriz Nivel × Compromiso ----------

/** Umbrales de la matriz. Se ajustan con datos reales tras las primeras 2 o 3 semanas. */
export const UMBRAL_NIVEL_ALTO = 300;
export const UMBRAL_COMPROMISO_ALTO = 50;

export type Cuadrante = "avanzan" | "saben_no_participan" | "se_esfuerzan" | "en_riesgo";

export const CUADRANTE_LABEL: Record<Cuadrante, string> = {
  avanzan: "Avanzan",
  saben_no_participan: "Saben, pero no participan",
  se_esfuerzan: "Se esfuerzan, pero les cuesta",
  en_riesgo: "En riesgo",
};

export const CUADRANTE_ACCION: Record<Cuadrante, string> = {
  avanzan: "Dales retos de su rama o de nivel más alto.",
  saben_no_participan: "Un mensaje directo: muéstrales un reto que les sirva en su trabajo.",
  se_esfuerzan: "Necesitan apoyo: revisa sus «Me trabé» y sus entregas.",
  en_riesgo: "Contacto personal esta semana.",
};

export function cuadrante(nivelIA: number, compromiso: number): Cuadrante {
  const nivelAlto = nivelIA >= UMBRAL_NIVEL_ALTO;
  const compromisoAlto = compromiso >= UMBRAL_COMPROMISO_ALTO;
  if (nivelAlto && compromisoAlto) return "avanzan";
  if (nivelAlto) return "saben_no_participan";
  if (compromisoAlto) return "se_esfuerzan";
  return "en_riesgo";
}

// ---------- Agregados ----------

export function mediana(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}
