import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { getDb, type Db } from "../../db/index.ts";
import { allowlist, entregas, events, nivelacionTomas, users } from "../../db/schema.ts";
import type { RetoMeta } from "../content/tipos.ts";
import { AREA_LABEL } from "../content/taxonomia.ts";
import { etiquetaConOtra, type Respuestas } from "../nivelacion/cuestionario.ts";
import { calcularNivel } from "../nivelacion/score.ts";
import { areaDeE1 } from "../nivelacion/toma.ts";
import {
  alertaTiempo,
  baseDeNivelacion,
  calcularCompromiso,
  calcularNivelIA,
  cuadrante,
  mediana,
  tiempoDelReto,
  ultimaPorReto,
  type Cuadrante,
  type EstadoEntrega,
  type ResultadoCompromiso,
  type ResultadoNivelIA,
} from "../puntaje/index.ts";
import { retosVigentesMeta } from "../verificacion/index.ts";
import { etiquetaEmpresa } from "./personas.ts";

/**
 * Admin · Tablero (S10, D20). Se calcula en cada pedido desde eventos + tablas de dominio (I12): no hay
 * contadores ni puntajes guardados. Solo para el superadmin (quien llama ya lo validó, I2); el
 * superadmin queda fuera de todo (D7). Sin rankings: las personas van en orden alfabético (regla 7).
 */

const DIA_MS = 24 * 60 * 60 * 1000;
export const SIN_EMPRESA = "Sin empresa";
export const SIN_AREA = "Sin área";

export type AlertaReto = { retoId: string; titulo: string; minutos: number; estimadoMin: number; tipo: "muy_rapido" | "le_costo" };

export type PersonaTablero = {
  email: string;
  nombre: string;
  empresa: string;
  area: string;
  situacion: "sin_ingreso" | "sin_nivelacion" | "activa";
  nivelIA: ResultadoNivelIA | null;
  compromiso: ResultadoCompromiso | null;
  cuadrante: Cuadrante | null;
  tronco: { hechos: number; total: number };
  retosUltimos7: number;
  alertas: AlertaReto[];
  ultimaActividad: Date | null;
};

export type GrupoTablero = {
  clave: string;
  etiqueta: string;
  personas: number;
  activas: number;
  medianaNivelIA: number | null;
  medianaCompromiso: number | null;
  /** Promedio del % del tronco común entre las personas activas; nulo si no hay. */
  avanceTronco: number | null;
  retosUltimos7: number;
  cuadrantes: Record<Cuadrante, number>;
  alertas: number;
};

export type Tablero = {
  total: GrupoTablero;
  empresas: (GrupoTablero & { areas: (GrupoTablero & { miembros: PersonaTablero[] })[] })[];
  personas: PersonaTablero[];
  calculadoEn: Date;
};

/** Lo que el tablero lee de la base, ya plano. `construirTablero` es pura para poder probarla. */
export type DatosTablero = {
  participantes: { email: string; userId: string | null; nombre: string | null }[];
  tomas1: { userId: string; respuestas: Partial<Respuestas> & Record<string, unknown>; area: string | null }[];
  entregas: { userId: string; retoSlug: string; estado: EstadoEntrega; creadaEn: Date }[];
  /** Todos los eventos de los participantes salvo `login`. */
  eventos: { userId: string; retoId: string | null; tipo: string; createdAt: Date }[];
};

const normalizar = (s: string) => s.trim().toLocaleLowerCase("es").normalize("NFD").replace(/\p{M}/gu, "");

function cuadrantesVacios(): Record<Cuadrante, number> {
  return { avanzan: 0, saben_no_participan: 0, se_esfuerzan: 0, en_riesgo: 0 };
}

export function agrupar(clave: string, etiqueta: string, ps: PersonaTablero[]): GrupoTablero {
  const activas = ps.filter((p) => p.situacion === "activa");
  const cuadrantes = cuadrantesVacios();
  for (const p of activas) if (p.cuadrante) cuadrantes[p.cuadrante]++;
  return {
    clave,
    etiqueta,
    personas: ps.length,
    activas: activas.length,
    medianaNivelIA: mediana(activas.map((p) => p.nivelIA!.total)),
    medianaCompromiso: mediana(activas.map((p) => p.compromiso!.total)),
    avanceTronco: activas.length
      ? Math.round((activas.reduce((s, p) => s + (p.tronco.total ? p.tronco.hechos / p.tronco.total : 0), 0) / activas.length) * 100)
      : null,
    retosUltimos7: ps.reduce((s, p) => s + p.retosUltimos7, 0),
    cuadrantes,
    alertas: ps.reduce((s, p) => s + p.alertas.length, 0),
  };
}

export function construirTablero(datos: DatosTablero, retos: RetoMeta[], ahora: Date): Tablero {
  const porId = new Map(retos.map((r) => [r.id, r]));
  const tronco = retos.filter((r) => r.recorrido === "tronco-comun" && r.bloquea !== false);
  const tomaDe = new Map(datos.tomas1.map((t) => [t.userId, t]));
  const entregasDe = new Map<string, DatosTablero["entregas"]>();
  for (const e of datos.entregas) entregasDe.set(e.userId, [...(entregasDe.get(e.userId) ?? []), e]);
  const eventosDe = new Map<string, DatosTablero["eventos"]>();
  for (const e of datos.eventos) eventosDe.set(e.userId, [...(eventosDe.get(e.userId) ?? []), e]);

  const personas: PersonaTablero[] = datos.participantes.map((p) => {
    const nombre = p.nombre || p.email;
    const vacia = {
      email: p.email,
      nombre,
      empresa: SIN_EMPRESA,
      area: SIN_AREA,
      nivelIA: null,
      compromiso: null,
      cuadrante: null,
      tronco: { hechos: 0, total: tronco.length },
      retosUltimos7: 0,
      alertas: [],
      ultimaActividad: null,
    };
    if (!p.userId) return { ...vacia, situacion: "sin_ingreso" as const };
    const toma = tomaDe.get(p.userId);
    const ents = entregasDe.get(p.userId) ?? [];
    const evs = eventosDe.get(p.userId) ?? [];
    const ultimaActividad = evs.length ? new Date(Math.max(...evs.map((e) => e.createdAt.getTime()))) : null;
    if (!toma) return { ...vacia, situacion: "sin_nivelacion" as const, ultimaActividad };

    const areaClave = areaDeE1(toma.area ?? undefined);
    const area = areaClave ? AREA_LABEL[areaClave] : etiquetaConOtra("Otra", toma.respuestas.E1_otra);
    const empresa = etiquetaEmpresa(toma.respuestas) ?? SIN_EMPRESA;

    // I18: la base se recalcula desde las respuestas crudas con el scoring vigente.
    const base = baseDeNivelacion(calcularNivel(toma.respuestas));
    const nivelIA = calcularNivelIA(
      base,
      ents.map((e) => ({ retoId: e.retoSlug, estado: e.estado, creadaEn: e.creadaEn })),
      (id) => porId.get(id)?.nivel,
    );
    const compromiso = calcularCompromiso(
      evs.map((e) => e.createdAt),
      ents.map((e) => ({ retoId: e.retoSlug, creadaEn: e.creadaEn })),
      ahora,
    );

    // Tiempo por reto: solo retos entregados, desde su primer evento hasta la primera entrega.
    const alertas: AlertaReto[] = [];
    const primeraEntrega = new Map<string, Date>();
    for (const e of ents) {
      const previa = primeraEntrega.get(e.retoSlug);
      if (!previa || e.creadaEn < previa) primeraEntrega.set(e.retoSlug, e.creadaEn);
    }
    for (const [retoId, hasta] of primeraEntrega) {
      const reto = porId.get(retoId);
      if (!reto) continue;
      const fechas = evs.filter((e) => e.retoId === retoId).map((e) => e.createdAt);
      const minutos = tiempoDelReto(fechas, hasta);
      const tipo = alertaTiempo(minutos, reto.duracionMin);
      if (tipo !== "normal") alertas.push({ retoId, titulo: reto.titulo, minutos, estimadoMin: reto.duracionMin, tipo });
    }

    const entregados = new Set(ultimaPorReto(ents.map((e) => ({ retoId: e.retoSlug, estado: e.estado, creadaEn: e.creadaEn }))).keys());
    const hace7 = ahora.getTime() - 7 * DIA_MS;
    return {
      email: p.email,
      nombre,
      empresa,
      area,
      situacion: "activa" as const,
      nivelIA,
      compromiso,
      cuadrante: cuadrante(nivelIA.total, compromiso.total),
      tronco: { hechos: tronco.filter((r) => entregados.has(r.id)).length, total: tronco.length },
      retosUltimos7: new Set(ents.filter((e) => e.creadaEn.getTime() > hace7 && e.creadaEn <= ahora).map((e) => e.retoSlug)).size,
      alertas,
      ultimaActividad,
    };
  });

  personas.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  // Grupo → empresa → área. Las etiquetas escritas a mano («Otra: Percival») se agrupan sin tildes ni mayúsculas.
  const porEmpresa = new Map<string, PersonaTablero[]>();
  for (const p of personas) {
    const k = normalizar(p.empresa);
    porEmpresa.set(k, [...(porEmpresa.get(k) ?? []), p]);
  }
  const empresas = [...porEmpresa.entries()]
    .map(([k, ps]) => {
      const porArea = new Map<string, PersonaTablero[]>();
      for (const p of ps) {
        const ka = normalizar(p.area);
        porArea.set(ka, [...(porArea.get(ka) ?? []), p]);
      }
      return {
        ...agrupar(k, ps[0].empresa, ps),
        areas: [...porArea.entries()]
          .map(([ka, pa]) => ({ ...agrupar(`${k}/${ka}`, pa[0].area, pa), miembros: pa }))
          .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es")),
      };
    })
    .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es"));

  return { total: agrupar("todo", "Todo el grupo", personas), empresas, personas, calculadoEn: ahora };
}

/** Carga desde la base y arma el tablero. */
export async function cargarTablero(retosDados?: RetoMeta[], db: Db = getDb(), ahora: Date = new Date()): Promise<Tablero> {
  // I28: sin lista explícita, los retos vigentes de ESTE pedido (MDX + verificación en la plataforma).
  const retos = retosDados ?? (await retosVigentesMeta(db));
  const participantes = await db
    .select({ email: allowlist.email, userId: users.id, nombre: users.name })
    .from(allowlist)
    .leftJoin(users, eq(sql`lower(btrim(${users.email}))`, allowlist.email))
    .where(and(eq(allowlist.activo, true), ne(allowlist.rol, "superadmin")));
  const ids = participantes.map((p) => p.userId).filter((id): id is string => !!id);

  const [tomas1, ents, evs] = ids.length
    ? await Promise.all([
        db
          .select({ userId: nivelacionTomas.userId, respuestas: nivelacionTomas.respuestas, area: nivelacionTomas.area })
          .from(nivelacionTomas)
          .where(and(inArray(nivelacionTomas.userId, ids), eq(nivelacionTomas.toma, 1))),
        db
          .select({ userId: entregas.userId, retoSlug: entregas.retoSlug, estado: entregas.estado, creadaEn: entregas.creadaEn })
          .from(entregas)
          .where(inArray(entregas.userId, ids)),
        db
          .select({ userId: events.userId, retoId: events.retoId, tipo: events.tipo, createdAt: events.createdAt })
          .from(events)
          .where(and(inArray(events.userId, ids), ne(events.tipo, "login"))),
      ])
    : [[], [], []];

  return construirTablero(
    {
      participantes,
      tomas1: tomas1 as DatosTablero["tomas1"],
      entregas: ents,
      eventos: evs.filter((e): e is DatosTablero["eventos"][number] => !!e.userId),
    },
    retos,
    ahora,
  );
}
