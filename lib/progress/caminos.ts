import { and, eq, sql } from "drizzle-orm";
import { getDb, type Db } from "../../db/index.ts";
import { caminosElegidos } from "../../db/schema.ts";
import { registrarEvento } from "../events/index.ts";
import type { RetoRef } from "../unlock/tipos.ts";

/**
 * Caminos (D13, I26). Un reto con caminos tiene pasos comunes y pasos de cada camino. La persona elige
 * un camino al empezar y puede cambiarlo cuando quiera:
 * - el progreso se guarda por paso (`progreso_pasos`) y cambiar de camino NO lo toca: los pasos comunes
 *   se conservan, y los de otro camino quedan guardados por si vuelve;
 * - el reto se completa con los pasos comunes MÁS los del camino elegido.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ErrorDeCamino extends Error {
  constructor(readonly motivo: "camino_invalido" | "intento_invalido") {
    super(motivo);
  }
}

export { avanceDelReto, pasosEfectivos, type Avance } from "./avance.ts";

export async function caminoElegido(userId: string, retoSlug: string, db: Db = getDb()): Promise<string | null> {
  const [fila] = await db
    .select({ camino: caminosElegidos.camino })
    .from(caminosElegidos)
    .where(and(eq(caminosElegidos.userId, userId), eq(caminosElegidos.retoSlug, retoSlug)))
    .limit(1);
  return fila?.camino ?? null;
}

/**
 * Elige o cambia el camino. Una sola fila por (persona, reto); no toca `progreso_pasos` (I26). Emite
 * `camino_elegido` solo si el camino cambió de verdad (un reintento del mismo intento no duplica).
 * El que llama ya comprobó que la persona puede abrir el reto (I4).
 */
export async function elegirCamino(
  entrada: {
    userId: string;
    reto: Pick<RetoRef, "id" | "slug" | "version" | "caminos">;
    camino: string;
    intento: string;
  },
  db: Db = getDb(),
): Promise<{ cambio: boolean; anterior: string | null }> {
  const { userId, reto, camino, intento } = entrada;
  if (!UUID.test(intento)) throw new ErrorDeCamino("intento_invalido");
  if (!reto.caminos?.some((c) => c.id === camino)) throw new ErrorDeCamino("camino_invalido");

  return db.transaction(async (tx) => {
    // De a una por (persona, reto): sin esto, un doble clic lee el mismo `anterior` y emite el evento dos veces.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"camino:" + userId + ":" + reto.slug}))`);
    const anterior = await caminoElegido(userId, reto.slug, tx as unknown as Db);
    if (anterior === camino) return { cambio: false, anterior };
    await tx
      .insert(caminosElegidos)
      .values({ userId, retoSlug: reto.slug, camino })
      .onConflictDoUpdate({
        target: [caminosElegidos.userId, caminosElegidos.retoSlug],
        set: { camino, actualizadoEn: sql`now()` },
      });
    await registrarEvento(
      {
        tipo: "camino_elegido",
        userId,
        retoId: reto.id,
        retoVersion: reto.version,
        props: { camino, anterior },
        idempotencyKey: `camino_elegido:${userId}:${intento}`,
      },
      tx as unknown as Db,
    );
    return { cambio: true, anterior };
  });
}
