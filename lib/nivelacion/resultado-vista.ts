import { getRutas } from "../content/retos.ts";
import { esRecomendada } from "../content/rutas.ts";
import type { Respuestas } from "./cuestionario.ts";
import { calcularResultado, type Resultado } from "./resultado.ts";
import { areaDeE1, FRASE_NIVEL } from "./toma.ts";

export type ResultadoVista = Resultado & {
  /** Nombre del nivel en palabras («Inicial»…), para el lector de pantalla y el sello. */
  nivelTitulo: string;
  /** Rutas recomendadas para su área (D12: recomienda, no limita). Vacío si eligió «Otra». */
  rutas: string[];
};

/** Resultado de una toma + las rutas de su área (`content/rutas.yml`). Solo servidor. */
export function armarResultado(respuestas: Partial<Respuestas>): ResultadoVista {
  const resultado = calcularResultado(respuestas);
  const area = areaDeE1(respuestas.E1);
  return {
    ...resultado,
    nivelTitulo: FRASE_NIVEL[resultado.nivel].titulo,
    rutas: getRutas().filter((r) => esRecomendada(r, area)).map((r) => r.titulo),
  };
}
