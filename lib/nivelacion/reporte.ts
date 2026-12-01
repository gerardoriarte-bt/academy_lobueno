import { AREAS, AREA_LABEL, type Area } from "../content/taxonomia.ts";
import { EMPRESA_LABEL, EMPRESAS, type Respuestas } from "./cuestionario.ts";
import { AHORRO_ORDEN, calcularIndicadores, medianaOrdinal } from "./indicadores.ts";
import { calcularNivel, calcularPerfil, PERFILES, type Nivel, type Perfil } from "./score.ts";

/**
 * Reporte de la empresa (CAMBIOS.md §4). FUNCIÓN PURA: recibe las tomas ya filtradas (sin el
 * superadmin: D7) y devuelve solo agregados. Reglas de privacidad:
 *  - Un grupo con menos de `MINIMO_PERSONAS` personas NO se muestra desagregado.
 *  - Las áreas chicas y «Otra» se juntan en «Otras áreas». Si ese resto quedara con menos de 3, se le
 *    suma el área visible más pequeña: si no, restar «total − áreas» dejaría al descubierto a quien
 *    quedó fuera (supresión complementaria).
 *  - Lo mismo por EMPRESA, con el mismo umbral y la misma supresión complementaria: una empresa con
 *    menos de 3 personas no se muestra sola; ella y «Otra» se juntan en «Otras empresas».
 *  - El total también se oculta con menos de 3 personas.
 *  - Los textos libres (E5, E16) salen sin nombre ni área, en orden alfabético, y solo si hay 3 o más.
 *  - Los nombres solo existen en `referentes` (E17).
 */
export const MINIMO_PERSONAS = 3;

export type TomaReporte = {
  /** Solo para la lista de referentes (E17). */
  nombre: string;
  email: string;
  respuestas: Partial<Respuestas>;
};

export type Distribucion = Record<string, number>;

export type Agregado = {
  personas: number;
  niveles: Record<Nivel, number>;
  perfiles: Record<Perfil, number>;
  /** % con E3 de 3 días o más. */
  usoSemanalPct: number;
  /** E7: cuántas personas por escalón. */
  profundidad: Distribucion;
  /** % con al menos una herramienta con cuenta personal. */
  cuentaPersonalPct: number;
  /** % con E10 de 2 o más. */
  cuidadoDatosPct: number;
  /** % con «Sí» en E11. */
  conoceReglasPct: number;
  /** Mediana de E12 (id de la opción), o null si nadie respondió. */
  ahorroMediana: string | null;
  entorno: Distribucion;
  tiempoAprender: Distribucion;
  /** E14 agrupadas. */
  barreras: Distribucion;
  /** Por herramienta (E4): cuántas personas la usan con cuenta de la empresa y con cuenta personal. */
  herramientas: Record<string, { empresa: number; personal: number }>;
};

export type GrupoReporte = { clave: string; etiqueta: string; agregado: Agregado };

export type Referente = { nombre: string; email: string; area: string; respuesta: "si" | "tal-vez" };

export type Reporte = {
  /** Personas con evaluación (siempre se informa el número, también cuando el detalle se oculta). */
  personas: number;
  /** null si hay menos de `minimo` personas. */
  total: Agregado | null;
  grupos: GrupoReporte[];
  /** Áreas chicas y «Otra» juntas; null si no hay nadie o no se puede mostrar. */
  otras: GrupoReporte | null;
  /** Por empresa del grupo (mismo umbral de privacidad). */
  empresas: GrupoReporte[];
  /** Empresas chicas y «Otra» juntas; null si no hay nadie o no se puede mostrar. */
  otrasEmpresas: GrupoReporte | null;
  textos: { E5: string[]; E16: string[] } | null;
  referentes: Referente[];
};

const pct = (n: number, total: number) => (total === 0 ? 0 : Math.round((100 * n) / total));
const sumar = (d: Distribucion, clave: string | null) => {
  if (clave) d[clave] = (d[clave] ?? 0) + 1;
};

export function agregar(tomas: Pick<TomaReporte, "respuestas">[]): Agregado {
  const niveles: Record<Nivel, number> = { 1: 0, 2: 0, 3: 0 };
  const perfiles = Object.fromEntries(PERFILES.map((p) => [p, 0])) as Record<Perfil, number>;
  const profundidad: Distribucion = {};
  const entorno: Distribucion = {};
  const tiempoAprender: Distribucion = {};
  const barreras: Distribucion = {};
  const herramientas: Agregado["herramientas"] = {};
  const ahorros: number[] = [];
  let usoSemanal = 0;
  let cuentaPersonal = 0;
  let cuidadoDatos = 0;
  let conoceReglas = 0;

  for (const { respuestas: r } of tomas) {
    niveles[calcularNivel(r).nivel]++;
    perfiles[calcularPerfil(r)]++;
    const i = calcularIndicadores(r);
    if (i.usoSemanal) usoSemanal++;
    if (i.cuentaPersonal) cuentaPersonal++;
    if (i.cuidadoDatos) cuidadoDatos++;
    if (i.conoceReglas) conoceReglas++;
    if (i.ahorro !== null) ahorros.push(i.ahorro);
    sumar(profundidad, i.profundidad);
    sumar(entorno, i.entorno);
    sumar(tiempoAprender, i.tiempoAprender);
    sumar(barreras, typeof r.E14 === "string" ? r.E14 : null);
    if (r.E4 && typeof r.E4 === "object") {
      for (const [herr, cuenta] of Object.entries(r.E4)) {
        if (cuenta !== "empresa" && cuenta !== "personal") continue;
        const h = (herramientas[herr] ??= { empresa: 0, personal: 0 });
        h[cuenta]++;
      }
    }
  }
  const n = tomas.length;
  const mediana = medianaOrdinal(ahorros);
  return {
    personas: n,
    niveles,
    perfiles,
    usoSemanalPct: pct(usoSemanal, n),
    profundidad,
    cuentaPersonalPct: pct(cuentaPersonal, n),
    cuidadoDatosPct: pct(cuidadoDatos, n),
    conoceReglasPct: pct(conoceReglas, n),
    ahorroMediana: mediana === null ? null : AHORRO_ORDEN[mediana],
    entorno,
    tiempoAprender,
    barreras,
    herramientas,
  };
}

const areaClave = (t: TomaReporte): string => {
  const e1 = t.respuestas.E1;
  return (AREAS as readonly string[]).includes(e1 ?? "") ? (e1 as string) : "otra";
};

const empresaClave = (t: TomaReporte): string => {
  const e = t.respuestas.EMPRESA;
  return EMPRESAS.includes(e ?? "") ? (e as string) : "otra";
};

/**
 * Agrupa por una dimensión (área o empresa) con el umbral de privacidad. Un grupo con menos de `minimo`
 * personas no va solo; lo que queda fuera se junta en un resto. Si ese resto quedara con 1 o 2 personas
 * se le suma el grupo visible más pequeño (supresión complementaria: si no, «total − grupos» deja al
 * descubierto a quien quedó fuera).
 */
function agruparConMinimo(
  tomas: TomaReporte[],
  claves: readonly string[],
  claveDe: (t: TomaReporte) => string,
  etiqueta: (clave: string) => string,
  etiquetaResto: string,
  minimo: number,
): { grupos: GrupoReporte[]; resto: GrupoReporte | null } {
  const porClave = new Map<string, TomaReporte[]>();
  for (const t of tomas) {
    const k = claveDe(t);
    porClave.set(k, [...(porClave.get(k) ?? []), t]);
  }
  // Grupos con persona suficiente, en el orden del catálogo. «Otra» nunca va sola.
  const visibles = claves.filter((a) => (porClave.get(a)?.length ?? 0) >= minimo);
  let resto = tomas.filter((t) => !visibles.includes(claveDe(t)));
  while (resto.length > 0 && resto.length < minimo && visibles.length > 0) {
    let menor = 0;
    visibles.forEach((a, i) => {
      if (porClave.get(a)!.length <= porClave.get(visibles[menor])!.length) menor = i;
    });
    const [saca] = visibles.splice(menor, 1);
    resto = [...resto, ...porClave.get(saca)!];
  }
  return {
    grupos: visibles.map((a) => ({ clave: a, etiqueta: etiqueta(a), agregado: agregar(porClave.get(a)!) })),
    resto: resto.length >= minimo ? { clave: "otras", etiqueta: etiquetaResto, agregado: agregar(resto) } : null,
  };
}

export function construirReporte(tomas: TomaReporte[], minimo: number = MINIMO_PERSONAS): Reporte {
  const hayDetalle = tomas.length >= minimo;
  const porArea = hayDetalle
    ? agruparConMinimo(tomas, AREAS, areaClave, (a) => AREA_LABEL[a as Area], "Otras áreas", minimo)
    : { grupos: [], resto: null };
  const porEmpresa = hayDetalle
    ? agruparConMinimo(tomas, EMPRESAS, empresaClave, (e) => EMPRESA_LABEL[e] ?? e, "Otras empresas", minimo)
    : { grupos: [], resto: null };

  const texto = (k: "E5" | "E16") =>
    tomas
      .map((t) => t.respuestas[k])
      .filter((x): x is string => typeof x === "string" && x.trim() !== "")
      .sort((a, b) => a.localeCompare(b, "es"));

  const referentes: Referente[] = tomas
    .filter((t) => t.respuestas.E17 === "si" || t.respuestas.E17 === "tal-vez")
    .map((t) => {
      const k = areaClave(t);
      return {
        nombre: t.nombre,
        email: t.email,
        area: k === "otra" ? "Otra" : AREA_LABEL[k as Area],
        respuesta: t.respuestas.E17 as "si" | "tal-vez",
      };
    })
    .sort((a, b) => (a.respuesta === b.respuesta ? a.email.localeCompare(b.email) : a.respuesta === "si" ? -1 : 1));

  return {
    personas: tomas.length,
    total: hayDetalle ? agregar(tomas) : null,
    grupos: porArea.grupos,
    otras: porArea.resto,
    empresas: porEmpresa.grupos,
    otrasEmpresas: porEmpresa.resto,
    textos: hayDetalle ? { E5: texto("E5"), E16: texto("E16") } : null,
    referentes,
  };
}
