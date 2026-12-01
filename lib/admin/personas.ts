import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { getDb, type Db } from "../../db/index.ts";
import { allowlist, events, meTrabe, users } from "../../db/schema.ts";
import { MOTIVO_LABEL, type MotivoMeTrabe } from "../ayuda/motivos.ts";
import type { RetoMeta } from "../content/tipos.ts";
import { calcularEstados, cargarDatos, retosDelCatalogo } from "../unlock/index.ts";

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

export type FilaPersona = {
  email: string;
  /** Nulo si todavía no ha ingresado nunca. */
  userId: string | null;
  nombre: string;
  area: string | null;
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
  retos: RetoMeta[] = retosDelCatalogo(),
  db: Db = getDb(),
): Promise<FilaMeTrabe[]> {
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
  retos: RetoMeta[] = retosDelCatalogo(),
  db: Db = getDb(),
): Promise<FilaPersona[]> {
  const base = await db
    .select({
      email: allowlist.email,
      userId: users.id,
      nombre: users.name,
      area: users.area,
    })
    .from(allowlist)
    .leftJoin(users, eq(sql`lower(btrim(${users.email}))`, allowlist.email))
    .where(and(eq(allowlist.activo, true), ne(allowlist.rol, "superadmin")))
    .orderBy(allowlist.email);

  const ids = base.map((b) => b.userId).filter((id): id is string => !!id);
  const datos = await cargarDatos(ids, db);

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

  const ordenados = [...retos].sort((a, b) => a.orden - b.orden);

  return base.map((b) => {
    const nombre = b.nombre || b.email;
    if (!b.userId) {
      return {
        email: b.email,
        userId: null,
        nombre,
        area: null,
        situacion: "sin_ingreso" as const,
        retoActual: null,
        pasoActual: null,
        ultimaActividad: null,
        ultimoMeTrabe: null,
        desbloqueables: [],
      };
    }
    const d = datos.get(b.userId)!;
    const estados = calcularEstados(retos, d);
    const actual =
      ordenados.find((r) => estados.get(r.id)?.estado === "en-curso") ??
      ordenados.find((r) => estados.get(r.id)?.estado === "disponible");
    const hechos = actual ? (d.pasosHechos.get(actual.id) ?? new Set<string>()) : new Set<string>();
    const siguiente = actual?.pasos.findIndex((p) => !hechos.has(p.id)) ?? -1;
    const algunoCompletado = ordenados.some((r) => estados.get(r.id)?.estado === "completado");
    return {
      email: b.email,
      userId: b.userId,
      nombre,
      area: b.area,
      situacion: !actual ? (algunoCompletado ? ("termino_lo_disponible" as const) : ("sin_empezar" as const)) : ("en_camino" as const),
      retoActual: actual ? { orden: actual.orden, titulo: actual.titulo } : null,
      pasoActual:
        actual && siguiente >= 0
          ? { numero: siguiente + 1, total: actual.pasos.length, titulo: actual.pasos[siguiente].titulo }
          : null,
      ultimaActividad: ultimaPorUsuario.get(b.userId) ?? null,
      ultimoMeTrabe: ultimoTrabe.get(b.userId) ?? null,
      desbloqueables: ordenados
        .filter((r) => estados.get(r.id)?.estado === "bloqueado")
        .map((r) => ({ slug: r.slug, orden: r.orden, titulo: r.titulo })),
    };
  });
}
