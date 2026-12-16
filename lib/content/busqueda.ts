import { CATEGORIA_LABEL } from "./taxonomia.ts";
import type { RetoMeta } from "./tipos.ts";

/** Lo mínimo de una ruta que entra en la búsqueda. */
export type RutaBuscable = { id: string; titulo: string; descripcion: string; paraQuien?: string };

/** Minúsculas y sin tildes: «Análisis» y «analisis» son lo mismo. */
export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/**
 * Palabras de la consulta, normalizadas. Una «s» final se quita en palabras de más de 4 letras para que
 * «contratos» encuentre «contrato» (el texto en plural sigue coincidiendo porque se busca por subcadena).
 */
export function palabrasDe(consulta: string): string[] {
  return normalizar(consulta)
    .split(/[^a-z0-9ñ]+/)
    .filter((p) => p.length > 0)
    .map((p) => (p.length > 4 && p.endsWith("s") ? p.slice(0, -1) : p));
}

/** Todo el texto por el que se puede encontrar un reto, ya normalizado. */
export function textoBuscable(
  reto: Pick<
    RetoMeta,
    "titulo" | "resumen" | "paraQueSirve" | "herramientas" | "categorias" | "recorrido" | "ruta"
  >,
  rutas: readonly RutaBuscable[],
): string {
  const ruta = reto.ruta ? rutas.find((r) => r.id === reto.ruta) : undefined;
  return normalizar(
    [
      reto.titulo,
      reto.resumen,
      reto.paraQueSirve,
      reto.herramientas.join(" "),
      reto.categorias.map((c) => CATEGORIA_LABEL[c]).join(" "),
      reto.recorrido === "tronco-comun" ? "Tronco común" : "",
      ruta ? `${ruta.titulo} ${ruta.descripcion} ${ruta.paraQuien ?? ""}` : "",
    ].join(" "),
  );
}

/** Coincide si TODAS las palabras de la consulta aparecen en el texto (en cualquier orden). */
export function coincide(texto: string, palabras: readonly string[]): boolean {
  return palabras.every((p) => texto.includes(p));
}
