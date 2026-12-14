import { and, desc, eq, gte, isNull, or, sql, count } from "drizzle-orm";
import { getDb, type Db } from "../../db/index.ts";
import { avisos, avisosLecturas } from "../../db/schema.ts";
import { getReto } from "../content/retos.ts";
import { AREAS, AREA_LABEL, type Area } from "../content/taxonomia.ts";
import { registrarEvento } from "../events/index.ts";
import { areaDe, obtenerToma1 } from "../nivelacion/toma.ts";
import { areaDeDestino, esquemaAviso } from "./validar.ts";

export { sincronizarAvisosAutomaticos } from "./automaticos.ts";
export { esquemaAviso } from "./validar.ts";

/**
 * Avisos de la campana (D19). Todo se calcula en el servidor (I32): lista, contador y marcas de lectura.
 */

export type AvisoVista = {
  id: string;
  tipo: "manual" | "reto_nuevo" | "reto_actualizado";
  titulo: string;
  texto: string;
  /** Ruta interna al reto, o nulo si no hay enlace o el reto ya no existe. */
  enlace: string | null;
  creadoEn: Date;
  leido: boolean;
};

export type Lector = { id: string; rol: "participante" | "superadmin" };

type Alcance = { ver: false } | { ver: true; todo: true } | { ver: true; todo: false; area: Area | null; desde: Date };

/**
 * Qué puede ver esta persona (I32, I35).
 * - El superadmin (sin toma, D7) ve todos los avisos no archivados.
 * - Un participante sin toma 1 no ve ninguno.
 * - Un participante ve los de todos y los de su área (la de su nivelación MÁS reciente), y de los
 *   automáticos solo los creados desde su toma 1.
 */
async function alcanceDe(lector: Lector, db: Db): Promise<Alcance> {
  if (lector.rol === "superadmin") return { ver: true, todo: true };
  const toma1 = await obtenerToma1(lector.id, db);
  if (!toma1) return { ver: false };
  return { ver: true, todo: false, area: await areaDe(lector.id, db), desde: toma1.creadaEn };
}

function filtroVisible(alcance: Extract<Alcance, { ver: true }>) {
  const base = isNull(avisos.archivadoEn);
  if (alcance.todo) return base;
  const porArea = alcance.area ? or(isNull(avisos.area), eq(avisos.area, alcance.area)) : isNull(avisos.area);
  const porFecha = or(eq(avisos.tipo, "manual"), gte(avisos.creadoEn, alcance.desde));
  return and(base, porArea, porFecha);
}

const MAXIMO_EN_LISTA = 50;

/** La lista (más reciente primero) y el contador de sin leer de ESTA persona. El contador sale de la misma consulta. */
export async function avisosDe(lector: Lector, db: Db = getDb()): Promise<{ lista: AvisoVista[]; sinLeer: number }> {
  const alcance = await alcanceDe(lector, db);
  if (!alcance.ver) return { lista: [], sinLeer: 0 };
  const filas = await db
    .select({
      id: avisos.id,
      tipo: avisos.tipo,
      titulo: avisos.titulo,
      texto: avisos.texto,
      retoSlug: avisos.retoSlug,
      creadoEn: avisos.creadoEn,
      lectura: avisosLecturas.id,
    })
    .from(avisos)
    .leftJoin(avisosLecturas, and(eq(avisosLecturas.avisoId, avisos.id), eq(avisosLecturas.userId, lector.id)))
    .where(filtroVisible(alcance))
    .orderBy(desc(avisos.creadoEn), desc(avisos.id));
  const vistas: AvisoVista[] = filas.map((f) => ({
    id: f.id,
    tipo: f.tipo as AvisoVista["tipo"],
    titulo: f.titulo,
    texto: f.texto,
    enlace: f.retoSlug && getReto(f.retoSlug) ? `/reto/${f.retoSlug}` : null,
    creadoEn: f.creadoEn,
    leido: f.lectura !== null,
  }));
  return { lista: vistas.slice(0, MAXIMO_EN_LISTA), sinLeer: vistas.filter((v) => !v.leido).length };
}

/**
 * Marca como leídos los avisos que esta persona ve y aún no leyó (I32): una fila por (aviso, persona),
 * que no toca a nadie más. Emite `aviso_leido` por cada uno, en la misma transacción. Devuelve cuántos marcó.
 */
export async function marcarAvisosLeidos(lector: Lector, db: Db = getDb()): Promise<number> {
  const alcance = await alcanceDe(lector, db);
  if (!alcance.ver) return 0;
  return db.transaction(async (tx) => {
    const sinLeer = await tx
      .select({ id: avisos.id, tipo: avisos.tipo })
      .from(avisos)
      .leftJoin(avisosLecturas, and(eq(avisosLecturas.avisoId, avisos.id), eq(avisosLecturas.userId, lector.id)))
      .where(and(filtroVisible(alcance), isNull(avisosLecturas.id)));
    let marcados = 0;
    for (const a of sinLeer) {
      const [fila] = await tx
        .insert(avisosLecturas)
        .values({ avisoId: a.id, userId: lector.id })
        .onConflictDoNothing({ target: [avisosLecturas.avisoId, avisosLecturas.userId] })
        .returning({ id: avisosLecturas.id });
      if (!fila) continue;
      marcados++;
      await registrarEvento(
        {
          tipo: "aviso_leido",
          userId: lector.id,
          // Sin datos personales ni el texto del aviso: solo qué aviso y de qué tipo.
          props: { aviso_id: a.id, tipo: a.tipo },
          idempotencyKey: `aviso_leido:${a.id}:${lector.id}`,
        },
        tx as unknown as Db,
      );
    }
    return marcados;
  });
}

export type ResultadoCrear = { ok: true; id: string } | { ok: false; errores: string[] };

/**
 * Crea un aviso manual (I33). Quien llama ya validó que `adminId` es superadmin. Valida con Zod y
 * guarda la fila + el evento `aviso_creado` en la misma transacción.
 */
export async function crearAviso(
  entrada: { adminId: string; titulo: unknown; texto: unknown; retoSlug?: unknown; destino: unknown },
  db: Db = getDb(),
): Promise<ResultadoCrear> {
  const r = esquemaAviso.safeParse({ titulo: entrada.titulo, texto: entrada.texto, retoSlug: entrada.retoSlug || undefined, destino: entrada.destino });
  if (!r.success) {
    const destinoMal = r.error.issues.some((i) => i.path[0] === "destino");
    return {
      ok: false,
      errores: r.error.issues.filter((i) => i.path[0] !== "destino").map((i) => i.message).concat(destinoMal ? ["Elige para quién es el aviso."] : []),
    };
  }
  const datos = r.data;
  if (datos.retoSlug && !getReto(datos.retoSlug)) return { ok: false, errores: ["Ese reto no existe. Elige uno de la lista."] };
  return db.transaction(async (tx) => {
    const [fila] = await tx
      .insert(avisos)
      .values({
        tipo: "manual",
        titulo: datos.titulo,
        texto: datos.texto,
        retoSlug: datos.retoSlug,
        area: areaDeDestino(datos.destino),
        creadoPor: entrada.adminId,
      })
      .returning({ id: avisos.id });
    await registrarEvento(
      {
        tipo: "aviso_creado",
        userId: entrada.adminId,
        retoId: datos.retoSlug ?? undefined,
        props: { aviso_id: fila.id, destino: datos.destino, con_reto: datos.retoSlug !== null },
        idempotencyKey: `aviso_creado:${fila.id}`,
      },
      tx as unknown as Db,
    );
    return { ok: true as const, id: fila.id };
  });
}

/** Archiva un aviso (deja de verse para todos). Idempotente: archivar dos veces deja un solo evento. */
export async function archivarAviso(entrada: { adminId: string; avisoId: string }, db: Db = getDb()): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(entrada.avisoId)) return false;
  return db.transaction(async (tx) => {
    const [fila] = await tx
      .update(avisos)
      .set({ archivadoEn: sql`now()` })
      .where(and(eq(avisos.id, entrada.avisoId), isNull(avisos.archivadoEn)))
      .returning({ id: avisos.id, tipo: avisos.tipo });
    if (!fila) return false;
    await registrarEvento(
      {
        tipo: "aviso_archivado",
        userId: entrada.adminId,
        props: { aviso_id: fila.id, tipo: fila.tipo },
        idempotencyKey: `aviso_archivado:${fila.id}`,
      },
      tx as unknown as Db,
    );
    return true;
  });
}

export type FilaAvisoAdmin = {
  id: string;
  tipo: AvisoVista["tipo"];
  titulo: string;
  texto: string;
  enlace: string | null;
  destino: string;
  creadoEn: Date;
  archivado: boolean;
  lecturas: number;
};

/** La lista de Admin · Avisos: todos, los archivados al final. Solo la lee el superadmin (la página lo exige). */
export async function listarAvisosAdmin(db: Db = getDb()): Promise<FilaAvisoAdmin[]> {
  const filas = await db
    .select({
      id: avisos.id,
      tipo: avisos.tipo,
      titulo: avisos.titulo,
      texto: avisos.texto,
      retoSlug: avisos.retoSlug,
      area: avisos.area,
      creadoEn: avisos.creadoEn,
      archivadoEn: avisos.archivadoEn,
      lecturas: count(avisosLecturas.id),
    })
    .from(avisos)
    .leftJoin(avisosLecturas, eq(avisosLecturas.avisoId, avisos.id))
    .groupBy(avisos.id)
    .orderBy(sql`(${avisos.archivadoEn} is not null)`, desc(avisos.creadoEn), desc(avisos.id));
  return filas.map((f) => ({
    id: f.id,
    tipo: f.tipo as AvisoVista["tipo"],
    titulo: f.titulo,
    texto: f.texto,
    enlace: f.retoSlug && getReto(f.retoSlug) ? `/reto/${f.retoSlug}` : null,
    destino: f.area && (AREAS as readonly string[]).includes(f.area) ? AREA_LABEL[f.area as Area] : "Todos",
    creadoEn: f.creadoEn,
    archivado: f.archivadoEn !== null,
    lecturas: f.lecturas,
  }));
}
