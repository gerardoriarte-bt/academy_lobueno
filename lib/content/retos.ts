import { cargarContenido, formatearErrores, type ResultadoCarga } from "./cargar.ts";
import type { Atajo, Glosario, Plan, Reto, Ruta } from "./tipos.ts";

/**
 * Acceso al contenido desde las pantallas (servidor). Si algo no valida, **lanza**: así
 * `next build` falla aunque alguien se salte `pnpm content:check` (I8).
 * En producción se carga una vez; en desarrollo se relee para ver los cambios.
 */

let memo: ResultadoCarga | undefined;

function cargar(): ResultadoCarga {
  if (memo) return memo;
  const r = cargarContenido();
  if (r.errores.length > 0) {
    throw new Error(`El contenido no es válido (I8/I9):\n${formatearErrores(r.errores)}`);
  }
  if (process.env.NODE_ENV === "production") memo = r;
  return r;
}

export function getRetos(): Reto[] {
  return cargar().retos;
}

export function getReto(slug: string): Reto | undefined {
  return cargar().retos.find((r) => r.slug === slug);
}

export function getRutas(): Ruta[] {
  return cargar().rutas;
}

/** Atajos cargados (S2b: solo schema y loader; sin pantalla todavía). */
export function getAtajos(): Atajo[] {
  return cargar().atajos;
}

/** Ideas y rutas planeadas (`content/plan.yml`): solo las ve el superadmin en `/admin/plan`. */
export function getPlan(): Plan {
  return cargar().plan;
}

export function getGlosario(): Glosario {
  return cargar().glosario;
}
