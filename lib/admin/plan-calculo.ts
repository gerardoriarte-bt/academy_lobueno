import { RUTA_ATAJOS } from "../content/esquema.ts";
import { AREAS, NIVELES, type Area, type AreaOTodas, type Nivel } from "../content/taxonomia.ts";
import type { IdeaPlan, RutaPlaneada } from "../content/tipos.ts";

/**
 * Lógica pura de `/admin/plan` (docs/mapa-de-retos.md §2.2, §2.3, §4): matriz ruta × nivel, huecos,
 * cobertura por área y checklist. No toca disco ni base: recibe los datos y devuelve estructuras.
 */

/** Mínimo de retos para que una ruta nueva se publique (mapa §2.2). */
export const MINIMO_RETOS_RUTA = 3;

export type RetoPlan = {
  id: string;
  slug: string;
  titulo: string;
  nivel: Nivel;
  areas: AreaOTodas[];
  /** `tronco-comun` o `ruta`. */
  recorrido: "tronco-comun" | "ruta";
  ruta?: string;
  orden: number;
  verificado: string;
  /** Marcas `VERIFICAR` que quedan en el MDX. */
  porVerificar: number;
};

export type RutaPlan = { id: string; titulo: string; areas: readonly Area[] };
export type AtajoPlan = { id: string; titulo: string; verificado: string };

export const esVerificado = (r: { verificado: string }) => r.verificado !== "pendiente";

export type ChipPlan =
  | { tipo: "verificado"; id: string; titulo: string; slug: string }
  | { tipo: "pendiente"; id: string; titulo: string; slug: string; porVerificar: number }
  | { tipo: "idea"; id: string; titulo: string; prioridad: number }
  | { tipo: "en-escritura"; id: string; titulo: string; prioridad: number };

export type CeldaPlan = {
  /** `null` solo en la fila de atajos (no tienen nivel). */
  nivel: Nivel | null;
  chips: ChipPlan[];
  /** El mapa espera algo aquí. */
  esperada: boolean;
  /** Esperada y sin ningún reto real: falta desarrollarlo (tenga o no una idea). */
  hueco: boolean;
  /** Hueco que ni siquiera tiene una idea cargada en plan.yml. */
  sinIdea: boolean;
};

export type FilaPlan = {
  id: string;
  titulo: string;
  tipo: "tronco" | "ruta" | "atajos";
  /** Ruta que todavía no tiene retos reales (viene de `rutas_planeadas`). */
  planeada: boolean;
  retosReales: number;
  /** Cuántos retos faltan para llegar al mínimo de publicación (solo rutas). */
  faltanParaPublicar: number;
  celdas: CeldaPlan[];
};

/** ¿Qué niveles espera el mapa en cada fila? Tronco: solo 1. Rutas: entrada en 2 y cierre en 3 (§2.2). */
export function nivelesEsperados(tipo: FilaPlan["tipo"]): readonly Nivel[] {
  if (tipo === "tronco") return [1];
  if (tipo === "ruta") return [2, 3];
  return [];
}

const chipDeReto = (r: RetoPlan): ChipPlan =>
  esVerificado(r)
    ? { tipo: "verificado", id: r.id, titulo: r.titulo, slug: r.slug }
    : { tipo: "pendiente", id: r.id, titulo: r.titulo, slug: r.slug, porVerificar: r.porVerificar };

/** Las ideas cuyo id ya es un reto o atajo real no se cuentan como idea: ya existen. */
export function ideasVigentes(
  ideas: IdeaPlan[],
  retos: Pick<RetoPlan, "id">[],
  atajos: Pick<AtajoPlan, "id">[],
): IdeaPlan[] {
  const existentes = new Set([...retos.map((r) => r.id), ...atajos.map((a) => a.id)]);
  return ideas.filter((i) => !existentes.has(i.id));
}

const chipDeIdea = (i: IdeaPlan): ChipPlan => ({
  tipo: i.estado === "en-escritura" ? "en-escritura" : "idea",
  id: i.id,
  titulo: i.titulo,
  prioridad: i.prioridad,
});

function celda(
  nivel: Nivel | null,
  esperada: boolean,
  retos: RetoPlan[],
  atajos: AtajoPlan[],
  ideas: IdeaPlan[],
): CeldaPlan {
  const chips: ChipPlan[] = [
    ...retos.map(chipDeReto),
    ...atajos.map(
      (a): ChipPlan =>
        a.verificado !== "pendiente"
          ? { tipo: "verificado", id: a.id, titulo: a.titulo, slug: a.id }
          : { tipo: "pendiente", id: a.id, titulo: a.titulo, slug: a.id, porVerificar: 0 },
    ),
    ...[...ideas].sort((a, b) => a.prioridad - b.prioridad || a.id.localeCompare(b.id)).map(chipDeIdea),
  ];
  const reales = retos.length + atajos.length;
  return {
    nivel,
    chips,
    esperada,
    hueco: esperada && reales === 0,
    sinIdea: esperada && reales === 0 && ideas.length === 0,
  };
}

/**
 * La matriz: una fila por el tronco común, cada ruta (publicada y luego planeada) y los atajos;
 * una celda por nivel. Una celda esperada sin ningún reto real es un «hueco», tenga o no una idea.
 */
export function construirMatriz(entrada: {
  retos: RetoPlan[];
  rutas: RutaPlan[];
  planeadas: Pick<RutaPlaneada, "id" | "titulo">[];
  atajos: AtajoPlan[];
  ideas: IdeaPlan[];
}): FilaPlan[] {
  const ideas = ideasVigentes(entrada.ideas, entrada.retos, entrada.atajos);
  const ordenados = [...entrada.retos].sort((a, b) => a.orden - b.orden);

  const fila = (
    id: string,
    titulo: string,
    tipo: FilaPlan["tipo"],
    planeada: boolean,
    retos: RetoPlan[],
    ideasDeFila: IdeaPlan[],
  ): FilaPlan => {
    const esperados = nivelesEsperados(tipo);
    return {
      id,
      titulo,
      tipo,
      planeada,
      retosReales: retos.length,
      faltanParaPublicar: tipo === "ruta" ? Math.max(0, MINIMO_RETOS_RUTA - retos.length) : 0,
      celdas: NIVELES.map((n) =>
        celda(
          n,
          esperados.includes(n),
          retos.filter((r) => r.nivel === n),
          [],
          ideasDeFila.filter((i) => i.nivel === n),
        ),
      ),
    };
  };

  const filas: FilaPlan[] = [
    fila(
      "tronco-comun",
      "Tronco común",
      "tronco",
      false,
      ordenados.filter((r) => r.recorrido === "tronco-comun"),
      ideas.filter((i) => i.ruta === "tronco-comun"),
    ),
  ];
  for (const ruta of entrada.rutas) {
    filas.push(
      fila(
        ruta.id,
        ruta.titulo,
        "ruta",
        false,
        ordenados.filter((r) => r.ruta === ruta.id),
        ideas.filter((i) => i.ruta === ruta.id),
      ),
    );
  }
  for (const ruta of entrada.planeadas) {
    filas.push(fila(ruta.id, ruta.titulo, "ruta", true, [], ideas.filter((i) => i.ruta === ruta.id)));
  }
  filas.push({
    id: RUTA_ATAJOS,
    titulo: "Atajos",
    tipo: "atajos",
    planeada: false,
    retosReales: entrada.atajos.length,
    faltanParaPublicar: 0,
    // Los atajos no tienen nivel: una sola celda. El mapa espera al menos uno.
    celdas: [celda(null, true, [], entrada.atajos, ideas.filter((i) => i.ruta === RUTA_ATAJOS))],
  });
  return filas;
}

export type EstadoCobertura = "cubierta" | "falta-n2" | "sin-ruta-propia";

export type CoberturaArea = {
  area: Area;
  /** Rutas recomendadas para el área: publicadas y planeadas. */
  rutasRecomendadas: { id: string; titulo: string; planeada: boolean }[];
  n2: number;
  n3: number;
  estado: EstadoCobertura;
};

/**
 * Una ruta es «universal» cuando se recomienda para todas las áreas (p. ej. `agentes`). Sirve a todos,
 * así que no cuenta como la ruta propia de nadie (mapa §2.3: Legal «sin ruta propia» aunque tenga agentes).
 */
export const esUniversal = (areas: readonly Area[]) => AREAS.every((a) => areas.includes(a));

/**
 * Cobertura por área (mapa §2.3). Se calcula sobre las rutas PROPIAS: publicadas (con al menos un reto
 * real), recomendadas para el área y no universales.
 * - ninguna → «sin ruta propia» (✗);
 * - alguna, pero ningún reto de nivel 2 → «falta entrada n2» (⚠);
 * - si no → «cubierta» (✓).
 * `n2` y `n3` cuentan los retos reales de esas rutas propias.
 */
export function coberturaPorArea(entrada: {
  retos: RetoPlan[];
  rutas: RutaPlan[];
  planeadas: Pick<RutaPlaneada, "id" | "titulo" | "areas">[];
}): CoberturaArea[] {
  const conRetos = (id: string) => entrada.retos.some((r) => r.recorrido === "ruta" && r.ruta === id);
  return AREAS.map((area) => {
    const propias = entrada.rutas.filter((r) => r.areas.includes(area) && conRetos(r.id) && !esUniversal(r.areas));
    const retosPropios = entrada.retos.filter((r) => r.recorrido === "ruta" && propias.some((p) => p.id === r.ruta));
    const n2 = retosPropios.filter((r) => r.nivel === 2).length;
    const n3 = retosPropios.filter((r) => r.nivel === 3).length;
    const estado: EstadoCobertura = propias.length === 0 ? "sin-ruta-propia" : n2 === 0 ? "falta-n2" : "cubierta";
    return {
      area,
      rutasRecomendadas: [
        ...entrada.rutas
          .filter((r) => r.areas.includes(area))
          .map((r) => ({ id: r.id, titulo: r.titulo, planeada: !conRetos(r.id) })),
        ...entrada.planeadas
          .filter((r) => r.areas.includes(area))
          .map((r) => ({ id: r.id, titulo: r.titulo, planeada: true })),
      ],
      n2,
      n3,
      estado,
    };
  });
}

export type ItemChecklist = {
  clave: string;
  titulo: string;
  ruta: string;
  nivel: Nivel | null;
  areas: AreaOTodas[];
  /** 1 (primero) a 5. Los huecos sin idea no traen: van al final. */
  prioridad: number | null;
  estado: "hueco" | "idea" | "en-escritura" | "ya-es-reto" | "hecho";
  /** Solo se marca cuando la idea ya es un reto verificado. */
  hecho: boolean;
  nota?: string;
};

/**
 * La lista de próximos pasos: las ideas de plan.yml más los huecos que no tienen ninguna idea, por
 * prioridad. Se marca sola: una idea con el mismo `id` que un reto verificado queda hecha; si el reto
 * existe pero sigue pendiente, es «ya es reto» (falta verificarlo) y NO está hecha.
 */
export function armarChecklist(entrada: {
  ideas: IdeaPlan[];
  retos: Pick<RetoPlan, "id" | "verificado">[];
  atajos: AtajoPlan[];
  filas: FilaPlan[];
}): ItemChecklist[] {
  const reales = new Map<string, boolean>([
    ...entrada.retos.map((r) => [r.id, esVerificado(r)] as const),
    ...entrada.atajos.map((a) => [a.id, esVerificado(a)] as const),
  ]);
  const deIdeas: ItemChecklist[] = entrada.ideas.map((i) => {
    const real = reales.get(i.id);
    const hecho = real === true;
    return {
      clave: i.id,
      titulo: i.titulo,
      ruta: i.ruta,
      nivel: i.nivel ?? null,
      areas: i.areas,
      prioridad: i.prioridad,
      estado: hecho ? "hecho" : real === false ? "ya-es-reto" : i.estado,
      hecho,
      ...(i.nota ? { nota: i.nota } : {}),
    };
  });
  const deHuecos: ItemChecklist[] = entrada.filas.flatMap((f) =>
    f.celdas
      .filter((c) => c.sinIdea)
      .map(
        (c): ItemChecklist => ({
          clave: `hueco:${f.id}:${c.nivel ?? "-"}`,
          titulo: c.nivel === null ? "Primer atajo" : `${f.titulo}: falta un reto de nivel ${c.nivel}`,
          ruta: f.id,
          nivel: c.nivel,
          areas: [],
          prioridad: null,
          estado: "hueco",
          hecho: false,
        }),
      ),
  );
  return [...deIdeas, ...deHuecos].sort(
    (a, b) =>
      (a.prioridad ?? 99) - (b.prioridad ?? 99) ||
      Number(a.hecho) - Number(b.hecho) ||
      (a.nivel ?? 0) - (b.nivel ?? 0) ||
      a.clave.localeCompare(b.clave),
  );
}

export type ResumenPlan = {
  /** Retos reales que se pueden abrir (`estado: publicado`). */
  publicados: number;
  verificados: number;
  pendientes: number;
  /** Ideas vigentes sin empezar. */
  ideas: number;
  enEscritura: number;
  /** Retos reales + ideas vigentes: lo que tendría la academia al terminar el plan. */
  total: number;
  /** verificados / total, 0–100. */
  porcentaje: number;
};

export function resumirPlan(entrada: {
  retos: { id: string; verificado: string; estado: "publicado" | "borrador" }[];
  atajos: AtajoPlan[];
  ideas: IdeaPlan[];
}): ResumenPlan {
  const vigentes = ideasVigentes(entrada.ideas, entrada.retos, entrada.atajos);
  const verificados = entrada.retos.filter(esVerificado).length;
  const enEscritura = vigentes.filter((i) => i.estado === "en-escritura").length;
  const total = entrada.retos.length + vigentes.length;
  return {
    publicados: entrada.retos.filter((r) => r.estado === "publicado").length,
    verificados,
    pendientes: entrada.retos.length - verificados,
    ideas: vigentes.length - enEscritura,
    enEscritura,
    total,
    porcentaje: total === 0 ? 0 : Math.round((verificados / total) * 100),
  };
}
