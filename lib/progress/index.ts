import { and, eq } from "drizzle-orm";
import { getDb, type Db } from "../../db/index.ts";
import { events, progresoPasos } from "../../db/schema.ts";
import { registrarEvento } from "../events/index.ts";
import type { RetoRef } from "../unlock/tipos.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const esUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export class ErrorDeProgreso extends Error {
  constructor(readonly motivo: "paso_desconocido" | "intento_invalido" | "paso_de_otro_camino") {
    super(motivo);
  }
}

/**
 * Marca o desmarca un paso. Idempotente (I5) y anclado al ID del paso (I6).
 * - Marcar = insert con `on conflict do nothing` sobre unique (user, reto, paso); desmarcar = delete.
 * - El evento (`paso_completado` / `paso_desmarcado`) sale en la MISMA transacción y SOLO si el
 *   estado cambió de verdad: doble clic o dos pestañas no duplican progreso ni eventos (I5, I17).
 * - `intento` es el UUID de la acción del cliente: marcar → desmarcar → marcar son 3 eventos y un
 *   reintento del mismo intento no hace nada, ni siquiera después de otro cambio (I17).
 * El que llama ya comprobó que la persona puede abrir el reto (lib/unlock, I4).
 */
export async function marcarPaso(
  entrada: {
    userId: string;
    reto: RetoRef;
    pasoId: string;
    hecho: boolean;
    intento: string;
    /** Camino elegido (D13): un paso de otro camino no se marca. */
    camino?: string | null;
  },
  db: Db = getDb(),
): Promise<{ cambio: boolean }> {
  const { userId, reto, pasoId, hecho, intento, camino } = entrada;
  if (!esUuid(intento)) throw new ErrorDeProgreso("intento_invalido");
  const paso = reto.pasos.find((p) => p.id === pasoId);
  if (!paso) throw new ErrorDeProgreso("paso_desconocido");
  if (paso.camino && paso.camino !== camino) throw new ErrorDeProgreso("paso_de_otro_camino");

  const tipo = hecho ? "paso_completado" : "paso_desmarcado";
  const idempotencyKey = `${tipo}:${userId}:${intento}`;

  return db.transaction(async (tx) => {
    const [yaAplicado] = await tx
      .select({ id: events.id })
      .from(events)
      .where(eq(events.idempotencyKey, idempotencyKey))
      .limit(1);
    if (yaAplicado) return { cambio: false };

    let cambio: boolean;
    if (hecho) {
      const insertadas = await tx
        .insert(progresoPasos)
        .values({ userId, retoSlug: reto.slug, pasoId })
        .onConflictDoNothing({ target: [progresoPasos.userId, progresoPasos.retoSlug, progresoPasos.pasoId] })
        .returning({ id: progresoPasos.id });
      cambio = insertadas.length === 1;
    } else {
      const borradas = await tx
        .delete(progresoPasos)
        .where(
          and(
            eq(progresoPasos.userId, userId),
            eq(progresoPasos.retoSlug, reto.slug),
            eq(progresoPasos.pasoId, pasoId),
          ),
        )
        .returning({ id: progresoPasos.id });
      cambio = borradas.length >= 1;
    }
    if (cambio) {
      await registrarEvento(
        { tipo, userId, retoId: reto.id, retoVersion: reto.version, pasoId, idempotencyKey },
        tx as unknown as Db,
      );
    }
    return { cambio };
  });
}

/**
 * Ids de los pasos hechos, en el orden ACTUAL del reto. Se filtran los ids que el reto ya no
 * tiene (un paso retirado no cuenta ni rompe la barra); reordenar no mueve el progreso (I6).
 */
export async function pasosHechos(
  userId: string,
  reto: RetoRef,
  db: Db = getDb(),
): Promise<string[]> {
  const filas = await db
    .select({ pasoId: progresoPasos.pasoId })
    .from(progresoPasos)
    .where(and(eq(progresoPasos.userId, userId), eq(progresoPasos.retoSlug, reto.slug)));
  const hechos = new Set(filas.map((f) => f.pasoId));
  return reto.pasos.map((p) => p.id).filter((id) => hechos.has(id));
}
