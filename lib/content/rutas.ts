import type { Area, Nivel } from "./taxonomia.ts";
import type { RetoMeta, Ruta } from "./tipos.ts";

/** Una ruta con los números reales de sus retos (D12): lo usan el inicio y el catálogo. */
export type RutaConConteo = Ruta & {
  retos: number;
  /** Retos que ya se pueden hacer (los demás están en «Próximamente»). */
  publicados: number;
  nivelMin: Nivel | null;
  nivelMax: Nivel | null;
};

export function rutasConConteo(rutas: Ruta[], retos: Pick<RetoMeta, "ruta" | "estado" | "nivel">[]): RutaConConteo[] {
  return rutas.map((ruta) => {
    const suyos = retos.filter((r) => r.ruta === ruta.id);
    const niveles = suyos.map((r) => r.nivel);
    return {
      ...ruta,
      retos: suyos.length,
      publicados: suyos.filter((r) => r.estado === "publicado").length,
      nivelMin: niveles.length ? (Math.min(...niveles) as Nivel) : null,
      nivelMax: niveles.length ? (Math.max(...niveles) as Nivel) : null,
    };
  });
}

/** «Nivel 2 a 3» / «Nivel 3» / «Sin retos todavía». */
export function textoNiveles(r: Pick<RutaConConteo, "nivelMin" | "nivelMax">): string {
  if (r.nivelMin === null || r.nivelMax === null) return "Sin retos todavía";
  return r.nivelMin === r.nivelMax ? `Nivel ${r.nivelMin}` : `Nivel ${r.nivelMin} a ${r.nivelMax}`;
}

/** D12: el área solo destaca, nunca limita. `area` nulo («Otra») no destaca ninguna ruta. */
export function esRecomendada(ruta: Pick<Ruta, "areas">, area: Area | null): boolean {
  return area !== null && ruta.areas.includes(area);
}

/** Ejemplos de «Cómo lo aplicas»: primero los del área de la persona (si tiene una). */
export function ordenarAplicaciones<A extends { area: Area }>(aplicaciones: A[], area: Area | null): A[] {
  if (area === null) return aplicaciones;
  return [...aplicaciones.filter((a) => a.area === area), ...aplicaciones.filter((a) => a.area !== area)];
}
