import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { getDb, type Db } from "../../db/index.ts";
import { allowlist, events, meTrabe, nivelacionTomas, users } from "../../db/schema.ts";
import { MOTIVO_LABEL, type MotivoMeTrabe } from "../ayuda/motivos.ts";
import type { RetoMeta } from "../content/tipos.ts";
import { AREA_LABEL } from "../content/taxonomia.ts";
import { EMPRESA_LABEL, etiquetaConOtra } from "../nivelacion/cuestionario.ts";
import { FRASE_NIVEL, areaDeE1 } from "../nivelacion/toma.ts";
import { pasosEfectivos } from "../progress/caminos.ts";
import { calcularEstados, cargarDatos, ordenCatalogo } from "../unlock/index.ts";
import { retosVigentesMeta } from "../verificacion/index.ts";

export type FilaMeTrabe = {
  id: string;
  userId: string;
  persona: string;
  retoSlug: string;
  retoTitulo: string;
  pasoId: string;
  pasoTitulo: string;
  motivo: string;
  texto: string | null;
  creadoEn: Date;
};

export function etiquetaEmpresa(r: Record<string, unknown>): string | null {
  const e = r.EMPRESA;
  if (typeof e !== "string") return null; // tomas de antes de la v3 no tienen empresa
  return e === "otra" ? etiquetaConOtra("Otra", r.EMPRESA_otra) : (EMPRESA_LABEL[e] ?? null);
}

export type FilaPersona = {
  email: string;
  /** Nulo si todavía no ha ingresado nunca. */
  userId: string | null;
  nombre: string;
  /** Área de E1 de la toma 1 (texto legible); «Otra» si eligió Otra; nulo si aún no hace la nivelación. */
  area: string | null;
  /** Empresa del grupo (EMPRESA de la toma 1); «Otra: …» con el texto escrito; nulo si aún no hace la nivelación. */
  empresa: string | null;
  /** Nivel de la toma 1 en lenguaje humano; nulo si aún no la hace. */
  nivel: string | null;
  /** E16: la tarea que la persona quiere que la IA haga por ella. Solo la ve el superadmin (I3). */
  tarea: string | null;
  situacion: "sin_ingreso" | "en_camino" | "termino_lo_disponible" | "sin_empezar";
  retoActual: { orden: number; titulo: string } | null;
  pasoActual: { numero: number; total: number; titulo: string } | null;
  ultimaActividad: Date | null;
  ultimoMeTrabe: FilaMeTrabe | null;
  /** Retos que esta persona tiene bloqueados y se pueden desbloquear a mano (I7). */
  desbloqueables: { slug: string; orden: number; titulo: string }[];
};

function resolverMeTrabe(
  f: {
    id: string;
    userId: string;
    retoSlug: string;
    pasoId: string;
    motivo: string;
    texto: string | null;
    creadoEn: Date;
    nombre: string | null;
    email: string;
  },
  retos: RetoMeta[],
): FilaMeTrabe {
  const reto = retos.find((r) => r.slug === f.retoSlug);
  const paso = reto?.pasos.find((p) => p.id === f.pasoId);
  return {
    id: f.id,
    userId: f.userId,
    persona: f.nombre || f.email,
    retoSlug: f.retoSlug,
    retoTitulo: reto ? `${reto.orden} · ${reto.titulo}` : f.retoSlug,
    pasoId: f.pasoId,
    pasoTitulo: paso?.titulo ?? f.pasoId,
    motivo: MOTIVO_LABEL[f.motivo as MotivoMeTrabe] ?? f.motivo,
    texto: f.texto,
    creadoEn: f.creadoEn,
  };
}

/**
 * Todo «Me trabé» (I21), el más reciente primero: persona, reto, paso, motivo y hora. Sin filtrar
 * nada (no hay anónimos: `user_id` es NOT NULL). Solo para el superadmin; el que llama ya lo validó.
 */
export async function listarMeTrabe(
  opciones: { limite?: number } = {},
  retosDados?: RetoMeta[],
  db: Db = getDb(),
): Promise<FilaMeTrabe[]> {
  // I28: sin lista explícita, los retos vigentes de ESTE pedido (MDX + verificación en la plataforma).
  const retos = retosDados ?? (await retosVigentesMeta(db));
  const filas = await db
    .select({
      id: meTrabe.id,
      userId: meTrabe.userId,
      retoSlug: meTrabe.retoSlug,
      pasoId: meTrabe.pasoId,
      motivo: meTrabe.motivo,
      texto: meTrabe.texto,
      creadoEn: meTrabe.creadoEn,
      nombre: users.name,
      email: users.email,
    })
    .from(meTrabe)
    .innerJoin(users, eq(users.id, meTrabe.userId))
    .orderBy(desc(meTrabe.creadoEn))
    .limit(opciones.limite ?? 30);
  return filas.map((f) => resolverMeTrabe(f, retos));
}

/**
 * Admin · Personas: una fila por participante activo de la allowlist (el superadmin queda fuera:
 * D7), con su reto y paso actual, su última actividad y su último «Me trabé». Sin rankings ni
 * comparaciones: orden alfabético por email (regla 7).
 */
export async function listarPersonas(
  retosDados?: RetoMeta[],
  db: Db = getDb(),
): Promise<FilaPersona[]> {
  // I28: sin lista explícita, los retos vigentes de ESTE pedido (MDX + verificación en la plataforma).
  const retos = retosDados ?? (await retosVigentesMeta(db));
  const base = await db
    .select({
      email: allowlist.email,
      userId: users.id,
      nombre: users.name,
    })
    .from(allowlist)
    .leftJoin(users, eq(sql`lower(btrim(${users.email}))`, allowlist.email))
    .where(and(eq(allowlist.activo, true), ne(allowlist.rol, "superadmin")))
    .orderBy(allowlist.email);

  const ids = base.map((b) => b.userId).filter((id): id is string => !!id);
  const datos = await cargarDatos(ids, db);

  // Nivelación (toma 1): nivel, área y E16. Solo el superadmin llega aquí (I2, I3).
  const tomas = ids.length
    ? await db
        .select()
        .from(nivelacionTomas)
        .where(and(inArray(nivelacionTomas.userId, ids), eq(nivelacionTomas.toma, 1)))
    : [];
  const tomaPorUsuario = new Map(tomas.map((t) => [t.userId, t]));

  const actividad = ids.length
    ? await db
        .select({ userId: events.userId, ultima: sql<Date>`max(${events.createdAt})` })
        .from(events)
        .where(and(inArray(events.userId, ids), ne(events.tipo, "login")))
        .groupBy(events.userId)
    : [];
  const ultimaPorUsuario = new Map(actividad.map((a) => [a.userId, new Date(a.ultima)]));

  const trabes = ids.length
    ? await db
        .select({
          id: meTrabe.id,
          userId: meTrabe.userId,
          retoSlug: meTrabe.retoSlug,
          pasoId: meTrabe.pasoId,
          motivo: meTrabe.motivo,
          texto: meTrabe.texto,
          creadoEn: meTrabe.creadoEn,
          nombre: users.name,
          email: users.email,
        })
        .from(meTrabe)
        .innerJoin(users, eq(users.id, meTrabe.userId))
        .where(inArray(meTrabe.userId, ids))
        .orderBy(desc(meTrabe.creadoEn))
    : [];
  const ultimoTrabe = new Map<string, FilaMeTrabe>();
  for (const t of trabes) if (!ultimoTrabe.has(t.userId)) ultimoTrabe.set(t.userId, resolverMeTrabe(t, retos));

  const ordenados = ordenCatalogo(retos);

  return base.map((b) => {
    const nombre = b.nombre || b.email;
    if (!b.userId) {
      return {
        email: b.email,
        userId: null,
        nombre,
        area: null,
        empresa: null,
        nivel: null,
        tarea: null,
        situacion: "sin_ingreso" as const,
        retoActual: null,
        pasoActual: null,
        ultimaActividad: null,
        ultimoMeTrabe: null,
        desbloqueables: [],
      };
    }
    const d = datos.get(b.userId)!;
    const toma = tomaPorUsuario.get(b.userId);
    const areaToma = toma ? areaDeE1(toma.area ?? undefined) : null;
    const e16 = toma?.respuestas.E16;
    const estados = calcularEstados(retos, d);
    const actual =
      ordenados.find((r) => estados.get(r.id)?.estado === "en-curso") ??
      ordenados.find((r) => estados.get(r.id)?.estado === "disponible");
    const hechos = actual ? (d.pasosHechos.get(actual.id) ?? new Set<string>()) : new Set<string>();
    // Solo cuentan los pasos comunes y los del camino que eligió (D13, I26).
    const efectivos = actual ? pasosEfectivos(actual.pasos, d.caminos.get(actual.slug)) : [];
    const siguiente = efectivos.findIndex((p) => !hechos.has(p.id));
    const algunoCompletado = ordenados.some((r) => estados.get(r.id)?.estado === "completado");
    return {
      email: b.email,
      userId: b.userId,
      nombre,
      // «Otra» lleva el texto que escribió la persona («Otra: Finanzas»); no limita nada (D12).
      area: toma ? (areaToma ? AREA_LABEL[areaToma] : etiquetaConOtra("Otra", toma.respuestas.E1_otra)) : null,
      empresa: toma ? etiquetaEmpresa(toma.respuestas) : null,
      nivel: toma ? FRASE_NIVEL[toma.nivel as 1 | 2 | 3].titulo : null,
      tarea: typeof e16 === "string" && e16.trim() ? e16 : null,
      situacion: !actual ? (algunoCompletado ? ("termino_lo_disponible" as const) : ("sin_empezar" as const)) : ("en_camino" as const),
      retoActual: actual ? { orden: actual.orden, titulo: actual.titulo } : null,
      pasoActual:
        actual && siguiente >= 0
          ? { numero: siguiente + 1, total: efectivos.length, titulo: efectivos[siguiente].titulo }
          : null,
      ultimaActividad: ultimaPorUsuario.get(b.userId) ?? null,
      ultimoMeTrabe: ultimoTrabe.get(b.userId) ?? null,
      desbloqueables: ordenados
        .filter((r) => estados.get(r.id)?.estado === "bloqueado")
        .map((r) => ({ slug: r.slug, orden: r.orden, titulo: r.titulo })),
    };
  });
}
