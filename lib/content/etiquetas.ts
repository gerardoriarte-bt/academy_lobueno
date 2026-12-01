import { EQUIPO_LABEL } from "./taxonomia.ts";
import type { RetoMeta } from "./tipos.ts";

export type EtiquetaReto = "requiere-codigo" | "equipo" | "en-ingles";

/**
 * Etiquetas de requisitos del reto (catálogo y página): «Requiere código», «Mac con chip Apple» y
 * «En inglés». Salen del frontmatter, no de la interfaz.
 */
export function etiquetasDe(
  reto: Pick<RetoMeta, "materiales" | "paraAprenderMas" | "requiereEquipo">,
): { id: EtiquetaReto; texto: string }[] {
  const recursos = [...reto.materiales, ...reto.paraAprenderMas];
  const salida: { id: EtiquetaReto; texto: string }[] = [];
  if (recursos.some((r) => r.requiereCodigo)) salida.push({ id: "requiere-codigo", texto: "Requiere código" });
  if (reto.requiereEquipo) salida.push({ id: "equipo", texto: EQUIPO_LABEL[reto.requiereEquipo] });
  if (recursos.some((r) => r.idioma === "en")) salida.push({ id: "en-ingles", texto: "En inglés" });
  return salida;
}
