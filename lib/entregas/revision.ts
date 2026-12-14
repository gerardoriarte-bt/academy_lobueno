import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, type Db } from "../../db/index.ts";
import { allowlist, entregas, users } from "../../db/schema.ts";
import type { RetoMeta } from "../content/tipos.ts";
import { registrarEvento } from "../events/index.ts";
import { esUuid } from "../progress/index.ts";
import { retosVigentesMeta } from "../verificacion/index.ts";

export const MAX_COMENTARIO = 2000;

export type ResultadoRevision =
  | { ok: true }
  | { ok: false; motivo: "entrega_no_existe" | "ya_revisada" | "comentario_requerido" | "comentario_muy_largo" | "resultado_invalido" };

/**
 * Revisión de Ger (I20): `enviada → aprobada | ajuste_pedido`, UNA sola vez por entrega. El UPDATE
 * solo toca filas todavía `enviada`: una decisión ya tomada (y su comentario) nunca se pisa, ni
 * por un doble clic ni por una pestaña vieja. El reenvío de la persona crea otra fila; esta no
 * se toca. El que llama ya validó que `adminId` es superadmin (server action o API de /admin).
 * Revisar NO re-bloquea nada (I7): el desbloqueo depende solo de que exista una entrega enviada.
 */
export async function revisarEntrega(
  entrada: { adminId: string; entregaId: string; resultado: "aprobada" | "ajuste_pedido"; comentario?: string | null },
  retosDados?: RetoMeta[],
  db: Db = getDb(),
): Promise<ResultadoRevision> {
  // I28: sin lista explícita, los retos vigentes de ESTE pedido (MDX + verificación en la plataforma).
  const retos = retosDados ?? (await retosVigentesMeta(db));
  if (entrada.resultado !== "aprobada" && entrada.resultado !== "ajuste_pedido") return { ok: false, motivo: "resultado_invalido" };
  if (!esUuid(entrada.entregaId)) return { ok: false, motivo: "entrega_no_existe" };
  const comentario = (entrada.comentario ?? "").trim();
  if (entrada.resultado === "ajuste_pedido" && !comentario) return { ok: false, motivo: "comentario_requerido" };
  if (comentario.length > MAX_COMENTARIO) return { ok: false, motivo: "comentario_muy_largo" };

  return db.transaction(async (tx) => {
    const actualizadas = await tx
      .update(entregas)
      .set({
        estado: entrada.resultado,
        comentario: comentario || null,
        revisadaEn: sql`now()`,
        revisadaPor: entrada.adminId,
      })
      .where(and(eq(entregas.id, entrada.entregaId), eq(entregas.estado, "enviada")))
      .returning({ userId: entregas.userId, retoSlug: entregas.retoSlug, retoVersion: entregas.retoVersion });

    if (actualizadas.length === 0) {
      const [existe] = await tx.select({ id: entregas.id }).from(entregas).where(eq(entregas.id, entrada.entregaId)).limit(1);
      return { ok: false as const, motivo: existe ? ("ya_revisada" as const) : ("entrega_no_existe" as const) };
    }

    const f = actualizadas[0];
    const reto = retos.find((r) => r.slug === f.retoSlug);
    await registrarEvento(
      {
        tipo: "entrega_revisada",
        userId: f.userId,
        retoId: reto?.id ?? f.retoSlug,
        retoVersion: f.retoVersion ?? undefined,
        props: { resultado: entrada.resultado, admin_id: entrada.adminId, entrega_id: entrada.entregaId },
        // Una revisión por entrega: la clave es la entrega, no el intento del clic.
        idempotencyKey: `entrega_revisada:${entrada.entregaId}`,
      },
      tx as unknown as Db,
    );
    return { ok: true as const };
  });
}

export type FilaRevision = {
  id: string;
  userId: string;
  persona: string;
  retoSlug: string;
  retoTitulo: string;
  tipo: "imagen" | "link" | "texto";
  estado: "enviada" | "aprobada" | "ajuste_pedido";
  /** Texto o link sin procesar (se escapa al mostrarlo). Vacío para imágenes. */
  contenido: string;
  comentario: string | null;
  creadaEn: Date;
  revisadaEn: Date | null;
  /** Si es un reenvío: lo que Ger había pedido en la entrega anterior. */
  reenvio: { comentarioAnterior: string | null } | null;
};

/**
 * Admin · Entregas: los pendientes (la más antigua primero, para que nada espere de más) y las
 * últimas revisadas. Sin las entregas del superadmin (D7). Solo para el superadmin: el que
 * llama ya lo validó.
 */
export async function listarColaRevision(
  opciones: { limiteRevisadas?: number } = {},
  retosDados?: RetoMeta[],
  db: Db = getDb(),
): Promise<{ pendientes: FilaRevision[]; revisadas: FilaRevision[] }> {
  // I28: sin lista explícita, los retos vigentes de ESTE pedido (MDX + verificación en la plataforma).
  const retos = retosDados ?? (await retosVigentesMeta(db));
  const anterior = alias(entregas, "anterior");
  const base = () =>
    db
      .select({
        id: entregas.id,
        userId: entregas.userId,
        retoSlug: entregas.retoSlug,
        tipo: entregas.tipo,
        estado: entregas.estado,
        contenido: entregas.contenido,
        comentario: entregas.comentario,
        creadaEn: entregas.creadaEn,
        revisadaEn: entregas.revisadaEn,
        esReenvio: sql<boolean>`${entregas.entregaAnteriorId} is not null`,
        comentarioAnterior: anterior.comentario,
        nombre: users.name,
        email: users.email,
      })
      .from(entregas)
      .innerJoin(users, eq(users.id, entregas.userId))
      .leftJoin(allowlist, eq(allowlist.email, sql`lower(btrim(${users.email}))`))
      .leftJoin(anterior, eq(anterior.id, entregas.entregaAnteriorId));
  const sinSuperadmin = sql`coalesce(${allowlist.rol}, 'participante') <> 'superadmin'`;

  const [pend, rev] = await Promise.all([
    base().where(and(eq(entregas.estado, "enviada"), sinSuperadmin)).orderBy(asc(entregas.creadaEn)),
    base()
      .where(and(ne(entregas.estado, "enviada"), sinSuperadmin))
      .orderBy(desc(entregas.revisadaEn))
      .limit(opciones.limiteRevisadas ?? 20),
  ]);

  const aFila = (f: (typeof pend)[number]): FilaRevision => {
    const reto = retos.find((r) => r.slug === f.retoSlug);
    return {
      id: f.id,
      userId: f.userId,
      persona: f.nombre || f.email,
      retoSlug: f.retoSlug,
      retoTitulo: reto ? `${reto.orden} · ${reto.titulo}` : f.retoSlug,
      tipo: f.tipo,
      estado: f.estado,
      contenido: f.tipo === "imagen" ? "" : f.contenido,
      comentario: f.comentario,
      creadaEn: f.creadaEn,
      revisadaEn: f.revisadaEn,
      reenvio: f.esReenvio ? { comentarioAnterior: f.comentarioAnterior } : null,
    };
  };
  return { pendientes: pend.map(aFila), revisadas: rev.map(aFila) };
}
