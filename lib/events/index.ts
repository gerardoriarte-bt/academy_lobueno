import { getDb, type Db } from "../../db/index.ts";
import { events } from "../../db/schema.ts";
import { esTipoDeEvento, type TipoDeEvento } from "./catalogo.ts";

export { TIPOS_DE_EVENTO, type TipoDeEvento } from "./catalogo.ts";

export type NuevoEvento = {
  tipo: TipoDeEvento;
  /** Nulo solo en feedback anónimo (I14). */
  userId: string | null;
  retoId?: string;
  retoVersion?: number;
  pasoId?: string;
  props?: Record<string, unknown>;
  /**
   * Sale de la acción del cliente (un UUID por intento), no de (user, paso): un reintento del
   * mismo intento es 1 evento; marcar → desmarcar → marcar son 3 (I17).
   */
  idempotencyKey: string;
};

/**
 * ÚNICA puerta de entrada de la medición. Nunca recibe una hora: `created_at` lo pone la base
 * de datos (I13). Devuelve `true` si insertó y `false` si era un reintento ya registrado.
 */
export async function registrarEvento(evento: NuevoEvento, db: Db = getDb()): Promise<boolean> {
  if (!esTipoDeEvento(evento.tipo)) throw new Error(`Tipo de evento desconocido: ${String(evento.tipo)}`);
  if (!evento.idempotencyKey) throw new Error("registrarEvento exige idempotencyKey.");
  // Se arma el insert campo por campo: cualquier otra cosa que venga (p. ej. `createdAt` de un
  // cliente) se descarta, no llega a la base.
  const insertados = await db
    .insert(events)
    .values({
      tipo: evento.tipo,
      userId: evento.userId,
      retoId: evento.retoId ?? null,
      retoVersion: evento.retoVersion ?? null,
      pasoId: evento.pasoId ?? null,
      props: evento.props ?? {},
      idempotencyKey: evento.idempotencyKey,
    })
    .onConflictDoNothing({ target: events.idempotencyKey })
    .returning({ id: events.id });
  return insertados.length === 1;
}
