import { and, desc, eq } from "drizzle-orm";
import { getDb, type Db } from "../../db/index.ts";
import { entregas } from "../../db/schema.ts";
import { registrarEvento } from "../events/index.ts";
import { esUuid } from "../progress/index.ts";
import type { RetoRef } from "../unlock/tipos.ts";

export const MAX_TEXTO_ENTREGA = 5000;

export type ResultadoEntrega =
  | { ok: true; creada: boolean }
  | { ok: false; motivo: "intento_invalido" | "vacia" | "muy_larga" | "link_invalido" | "tipo_no_soportado" };

/** Solo `https://` (I19). Devuelve el link normalizado o null. */
export function linkHttpsValido(valor: string): string | null {
  try {
    const url = new URL(valor.trim());
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Envía la entrega de un reto (S3: texto y link). El tipo lo manda el RETO, no el cliente.
 * Idempotente (I5): doble clic, reintento o dos pestañas dejan UNA entrega y UN evento
 * `entrega_enviada`. Si hay una entrega vigente (enviada o aprobada) no se crea otra; tras
 * «pedir ajuste» sí se crea una NUEVA vinculada a la anterior, sin tocar la original (I20).
 * TODO(S4): archivos `imagen` en MinIO (I19), revisión de Ger y su comentario.
 */
export async function enviarEntrega(
  entrada: { userId: string; reto: RetoRef & { entrega: { tipo: "imagen" | "link" | "texto" } }; contenido: string; intento: string },
  db: Db = getDb(),
): Promise<ResultadoEntrega> {
  const { userId, reto, intento } = entrada;
  if (!esUuid(intento)) return { ok: false, motivo: "intento_invalido" };
  const tipo = reto.entrega.tipo;
  if (tipo === "imagen") return { ok: false, motivo: "tipo_no_soportado" };

  let contenido = entrada.contenido.trim();
  if (!contenido) return { ok: false, motivo: "vacia" };
  if (contenido.length > MAX_TEXTO_ENTREGA) return { ok: false, motivo: "muy_larga" };
  if (tipo === "link") {
    const https = linkHttpsValido(contenido);
    if (!https) return { ok: false, motivo: "link_invalido" };
    contenido = https;
  }

  return db.transaction(async (tx) => {
    const [ultima] = await tx
      .select({ id: entregas.id, estado: entregas.estado })
      .from(entregas)
      .where(and(eq(entregas.userId, userId), eq(entregas.retoSlug, reto.slug)))
      .orderBy(desc(entregas.creadaEn))
      .limit(1);
    if (ultima && ultima.estado !== "ajuste_pedido") return { ok: true as const, creada: false };

    // Sin `target`: si choca el unique del intento o el de «una enviada por reto», no hace nada.
    const insertadas = await tx
      .insert(entregas)
      .values({
        userId,
        retoSlug: reto.slug,
        retoVersion: reto.version,
        tipo,
        contenido,
        entregaAnteriorId: ultima?.id ?? null,
        intento,
      })
      .onConflictDoNothing()
      .returning({ id: entregas.id });
    if (insertadas.length === 0) return { ok: true as const, creada: false };

    await registrarEvento(
      {
        tipo: "entrega_enviada",
        userId,
        retoId: reto.id,
        retoVersion: reto.version,
        props: { tipo },
        idempotencyKey: `entrega_enviada:${userId}:${intento}`,
      },
      tx as unknown as Db,
    );
    return { ok: true as const, creada: true };
  });
}

/** La entrega vigente de una persona en un reto (la más reciente), para mostrar «Entrega enviada». */
export async function entregaVigente(userId: string, retoSlug: string, db: Db = getDb()) {
  const [fila] = await db
    .select({ id: entregas.id, tipo: entregas.tipo, estado: entregas.estado, creadaEn: entregas.creadaEn })
    .from(entregas)
    .where(and(eq(entregas.userId, userId), eq(entregas.retoSlug, retoSlug)))
    .orderBy(desc(entregas.creadaEn))
    .limit(1);
  return fila ?? null;
}
