import type { EstadoPublicacion } from "../content/tipos.ts";

/** La verificación vigente de un reto: su última acción registrada es «verificar» (I28). */
export type VerificacionVigente = { version: number; fecha: Date; adminId: string | null; nota: string | null };

type ConEstado = { slug: string; estado: EstadoPublicacion; verificado: string; verificacionPlataforma?: { fecha: string; version: number } };

/**
 * D18 / I28, pura: aplica lo verificado en la plataforma a la lista de retos del MDX.
 * - Un reto `borrador` cuyo slug tiene una verificación vigente pasa a `publicado`.
 * - Un reto que ya trae fecha en el MDX no se toca (I30): no depende de la plataforma.
 * - Quien tiene verificación vigente expone `verificacionPlataforma` (fecha y versión verificada) para el panel.
 * - Si la versión del MDX cambió después (I31), el reto SIGUE publicado: no se compara la versión aquí.
 */
export function aplicarVerificaciones<R extends ConEstado>(retos: R[], vigentes: Map<string, VerificacionVigente>): R[] {
  return retos.map((r) => {
    if (r.verificado !== "pendiente") return r;
    const v = vigentes.get(r.slug);
    if (!v) return r;
    return {
      ...r,
      estado: "publicado" as const,
      verificacionPlataforma: { fecha: v.fecha.toISOString(), version: v.version },
    };
  });
}
