import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { getDb, type Db } from "../../db/index.ts";
import { revisionItemsReto, verificacionesRetos } from "../../db/schema.ts";
import { getReto, getRetos } from "../content/retos.ts";
import { aMeta, type Reto, type RetoMeta } from "../content/tipos.ts";
import { registrarEvento } from "../events/index.ts";
import { aplicarVerificaciones, type VerificacionVigente } from "./aplicar.ts";

export { aplicarVerificaciones, type VerificacionVigente } from "./aplicar.ts";

/**
 * Verificación en la plataforma (D18, I28–I31). El MDX dice `verificado: pendiente`; el superadmin lo
 * verifica desde Admin · Retos y queda un registro que solo suma. TODO gate, página y API usa
 * `retosVigentes()`: se calcula en cada pedido, sin caché entre pedidos.
 */

/**
 * Para cada reto, su ÚLTIMA acción registrada; solo entran los que terminan en «verificar» (I28).
 * Una sola consulta, con la base de datos: nada se guarda en memoria entre pedidos.
 */
export async function verificacionesVigentes(db: Db = getDb()): Promise<Map<string, VerificacionVigente>> {
  const filas = await db.execute<{
    reto_slug: string;
    reto_version: number;
    accion: string;
    admin_id: string | null;
    nota: string | null;
    creado_en: Date | string;
  }>(sql`select distinct on (reto_slug) reto_slug, reto_version, accion, admin_id, nota, creado_en
    from verificaciones_retos order by reto_slug, creado_en desc, id desc`);
  const mapa = new Map<string, VerificacionVigente>();
  for (const f of filas) {
    if (f.accion !== "verificar") continue;
    mapa.set(f.reto_slug, { version: f.reto_version, fecha: new Date(f.creado_en), adminId: f.admin_id, nota: f.nota });
  }
  return mapa;
}

/** Los retos completos con lo verificado en la plataforma aplicado (para páginas que necesitan el cuerpo). */
export async function retosVigentes(db: Db = getDb()): Promise<Reto[]> {
  return aplicarVerificaciones(getRetos(), await verificacionesVigentes(db));
}

/** Lo mismo, sin cuerpo: la lista que alimenta el desbloqueo, el catálogo y los gates. */
export async function retosVigentesMeta(db: Db = getDb()): Promise<RetoMeta[]> {
  return (await retosVigentes(db)).map(aMeta);
}

export type ResultadoVerificacion =
  | { ok: true }
  | { ok: false; motivo: "reto_no_existe" | "ya_publicado_en_repo" | "ya_verificado" | "no_verificado_en_plataforma" };

async function ultimaAccion(db: Db, slug: string): Promise<string | undefined> {
  const [f] = await db
    .select({ accion: verificacionesRetos.accion })
    .from(verificacionesRetos)
    .where(eq(verificacionesRetos.retoSlug, slug))
    .orderBy(sql`${verificacionesRetos.creadoEn} desc, ${verificacionesRetos.id} desc`)
    .limit(1);
  return f?.accion;
}

/**
 * Marca un reto como verificado (I29): UNA fila nueva + el evento `reto_verificado` en la MISMA transacción.
 * Quien llama ya validó que `adminId` es superadmin. Un reto que ya tiene fecha en el MDX no necesita esto.
 */
export async function verificarReto(
  entrada: { adminId: string; slug: string; nota?: string | null },
  db: Db = getDb(),
): Promise<ResultadoVerificacion> {
  const reto = getReto(entrada.slug);
  if (!reto) return { ok: false, motivo: "reto_no_existe" };
  if (reto.verificado !== "pendiente") return { ok: false, motivo: "ya_publicado_en_repo" };
  const nota = entrada.nota?.trim() ? entrada.nota.trim().slice(0, 2000) : null;
  return db.transaction(async (tx) => {
    // Serializa acciones del mismo reto: dos pedidos a la vez no se ven como «sin verificar».
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"verificacion:" + reto.slug}))`);
    if ((await ultimaAccion(tx as unknown as Db, reto.slug)) === "verificar") {
      return { ok: false as const, motivo: "ya_verificado" as const };
    }
    const [fila] = await tx
      .insert(verificacionesRetos)
      .values({ retoSlug: reto.slug, retoVersion: reto.version, accion: "verificar", adminId: entrada.adminId, nota })
      .returning({ id: verificacionesRetos.id });
    await registrarEvento(
      {
        tipo: "reto_verificado",
        userId: entrada.adminId,
        retoId: reto.id,
        retoVersion: reto.version,
        props: { admin_id: entrada.adminId },
        idempotencyKey: `reto_verificado:${fila.id}`,
      },
      tx as unknown as Db,
    );
    return { ok: true as const };
  });
}

/**
 * Deshace lo verificado en la plataforma (I30). No hace nada si el reto tiene fecha en el MDX (se
 * despublica desde el repo) ni si su última acción no es «verificar».
 */
export async function quitarVerificacion(
  entrada: { adminId: string; slug: string },
  db: Db = getDb(),
): Promise<ResultadoVerificacion> {
  const reto = getReto(entrada.slug);
  if (!reto) return { ok: false, motivo: "reto_no_existe" };
  if (reto.verificado !== "pendiente") return { ok: false, motivo: "ya_publicado_en_repo" };
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"verificacion:" + reto.slug}))`);
    if ((await ultimaAccion(tx as unknown as Db, reto.slug)) !== "verificar") {
      return { ok: false as const, motivo: "no_verificado_en_plataforma" as const };
    }
    const [fila] = await tx
      .insert(verificacionesRetos)
      .values({ retoSlug: reto.slug, retoVersion: reto.version, accion: "retirar", adminId: entrada.adminId })
      .returning({ id: verificacionesRetos.id });
    await registrarEvento(
      {
        tipo: "reto_verificacion_retirada",
        userId: entrada.adminId,
        retoId: reto.id,
        retoVersion: reto.version,
        props: { admin_id: entrada.adminId },
        idempotencyKey: `reto_verificacion_retirada:${fila.id}`,
      },
      tx as unknown as Db,
    );
    return { ok: true as const };
  });
}

/** Clave estable de un punto de «Qué verificar»: sale del texto, así que si el texto cambia, el punto queda sin revisar (I31). */
export function claveDeItem(item: { donde: string; texto: string }): string {
  return createHash("sha256").update(`${item.donde}\n${item.texto}`).digest("hex").slice(0, 16);
}

export type EstadoRevision = "funciona" | "problema";
export const esEstadoRevision = (v: unknown): v is EstadoRevision => v === "funciona" || v === "problema";

/** Guarda (upsert) la revisión de un punto. Quien llama ya validó que `adminId` es superadmin. */
export async function guardarRevisionItem(
  entrada: { adminId: string; slug: string; clave: string; estado: EstadoRevision; nota?: string | null },
  db: Db = getDb(),
): Promise<{ ok: true } | { ok: false; motivo: "reto_no_existe" | "estado_invalido" }> {
  if (!getReto(entrada.slug)) return { ok: false, motivo: "reto_no_existe" };
  if (!esEstadoRevision(entrada.estado) || !entrada.clave) return { ok: false, motivo: "estado_invalido" };
  const nota = entrada.nota?.trim() ? entrada.nota.trim().slice(0, 2000) : null;
  await db
    .insert(revisionItemsReto)
    .values({ retoSlug: entrada.slug, clave: entrada.clave, estado: entrada.estado, nota, adminId: entrada.adminId })
    .onConflictDoUpdate({
      target: [revisionItemsReto.retoSlug, revisionItemsReto.clave],
      set: { estado: entrada.estado, nota, adminId: entrada.adminId, actualizadoEn: sql`now()` },
    });
  return { ok: true };
}

export async function revisionesDe(slug: string, db: Db = getDb()): Promise<Map<string, { estado: EstadoRevision; nota: string | null }>> {
  const filas = await db
    .select({ clave: revisionItemsReto.clave, estado: revisionItemsReto.estado, nota: revisionItemsReto.nota })
    .from(revisionItemsReto)
    .where(and(eq(revisionItemsReto.retoSlug, slug)));
  return new Map(filas.filter((f) => esEstadoRevision(f.estado)).map((f) => [f.clave, { estado: f.estado as EstadoRevision, nota: f.nota }]));
}
