import type { Area, Nivel } from "./taxonomia.ts";
import type { RetoMeta, Ruta } from "./tipos.ts";
import { esRecomendada } from "./rutas.ts";
import { ordenCatalogo } from "../unlock/index.ts";
import type { EstadoReto } from "../unlock/tipos.ts";

/**
 * Lógica pura de `/mapa` (docs/mapa-de-retos.md §1, §2, §5). El estado de cada reto lo calcula
 * `lib/unlock` en el servidor; aquí solo se ordena y se decide qué se muestra y qué se enlaza.
 */

/** Los 3 niveles como escalera (mapa §1). */
export const NIVELES_MAPA: { nivel: Nivel; titulo: string; linea: string; herramientas: string[] }[] = [
  {
    nivel: 1,
    titulo: "Usas la IA con criterio",
    linea: "Pides bien, consultas tus documentos, verificas lo que responde y armas un asistente simple.",
    herramientas: ["Gemini", "NotebookLM", "Skills de Workspace", "Claude (chat y proyectos)"],
  },
  {
    nivel: 2,
    titulo: "Conectas piezas sin código",
    linea: "Armas flujos que corren solos, hojas que la IA entiende y conectores entre tus herramientas.",
    herramientas: ["Workspace Studio", "NotebookLM con fuentes que se sincronizan", "Conectores de Claude", "Tareas programadas"],
  },
  {
    nivel: 3,
    titulo: "Construyes e integras",
    linea: "Diseñas agentes, usas herramientas externas y armas sistemas de varios pasos con ayuda de la IA.",
    herramientas: ["n8n", "Claude Code", "Gemini CLI", "MCP", "Vercel"],
  },
];

/** Las habilidades que se construyen, en orden (mapa §1). */
export const HABILIDADES_MAPA: { titulo: string; linea: string }[] = [
  { titulo: "Pedir bien", linea: "Explicas qué necesitas con contexto, formato y ejemplos." },
  { titulo: "Consultar con criterio", linea: "Trabajas con tus documentos y detectas cuándo la IA inventa." },
  { titulo: "Delegar en un asistente", linea: "Le dejas a un asistente una tarea que repites." },
  { titulo: "Automatizar un flujo", linea: "Un proceso corre solo y tú solo revisas." },
  { titulo: "Diseñar agentes", linea: "Varios asistentes trabajan juntos, con control humano." },
];

export type NodoMapa = {
  id: string;
  slug: string;
  orden: number;
  titulo: string;
  nivel: Nivel;
  estado: EstadoReto;
  /** `bloquea: false`: no frena lo siguiente. */
  opcional: boolean;
  /** ¿Lleva enlace al reto? Solo si está abierto; el superadmin abre cualquiera (D7). */
  enlace: boolean;
  /** El reto en el que va la persona (primero en curso, si no el primero disponible). */
  actual: boolean;
};

export type CarrilMapa = { ruta: Ruta; recomendada: boolean; nodos: NodoMapa[] };

export type Mapa = {
  tronco: NodoMapa[];
  /** Solo las rutas con al menos un reto (mapa §5: no se muestran rutas vacías). */
  carriles: CarrilMapa[];
  /** Hay rutas recomendadas para el área de la persona. */
  hayRecomendadas: boolean;
};

/** D7: el superadmin abre cualquier reto que exista; una persona, solo los abiertos (I4). */
export function puedeEnlazar(estado: EstadoReto, esSuperadmin: boolean): boolean {
  return esSuperadmin || estado === "completado" || estado === "en-curso" || estado === "disponible";
}

type RetoMapa = Pick<RetoMeta, "id" | "slug" | "orden" | "titulo" | "nivel" | "recorrido" | "ruta"> & { bloquea?: boolean };

/** El reto en el que va la persona: igual que el inicio (en curso primero, luego el primero disponible). */
export function retoActual<R extends Pick<RetoMeta, "id" | "recorrido" | "ruta" | "orden">>(
  retos: R[],
  estados: ReadonlyMap<string, { estado: EstadoReto }>,
): R | undefined {
  const orden = ordenCatalogo(retos);
  const de = (r: R) => estados.get(r.id)?.estado;
  return orden.find((r) => de(r) === "en-curso") ?? orden.find((r) => de(r) === "disponible");
}

export function construirMapa(entrada: {
  retos: RetoMapa[];
  rutas: Ruta[];
  estados: ReadonlyMap<string, { estado: EstadoReto }>;
  area: Area | null;
  esSuperadmin: boolean;
}): Mapa {
  const { retos, rutas, estados, area, esSuperadmin } = entrada;
  const actual = retoActual(retos, estados);
  const nodo = (r: RetoMapa): NodoMapa => {
    const estado = estados.get(r.id)?.estado ?? "proximamente";
    return {
      id: r.id,
      slug: r.slug,
      orden: r.orden,
      titulo: r.titulo,
      nivel: r.nivel,
      estado,
      opcional: r.bloquea === false,
      enlace: puedeEnlazar(estado, esSuperadmin),
      actual: actual?.id === r.id,
    };
  };
  const porOrden = (a: RetoMapa, b: RetoMapa) => a.orden - b.orden;
  const carriles = rutas
    .map((ruta) => ({
      ruta,
      recomendada: esRecomendada(ruta, area),
      nodos: retos.filter((r) => r.recorrido === "ruta" && r.ruta === ruta.id).sort(porOrden).map(nodo),
    }))
    .filter((c) => c.nodos.length > 0);
  // Las recomendadas primero, sin ocultar las demás (D12); el resto conserva el orden de rutas.yml.
  const ordenados = [...carriles.filter((c) => c.recomendada), ...carriles.filter((c) => !c.recomendada)];
  return {
    tronco: retos.filter((r) => r.recorrido === "tronco-comun").sort(porOrden).map(nodo),
    carriles: ordenados,
    hayRecomendadas: ordenados.some((c) => c.recomendada),
  };
}
