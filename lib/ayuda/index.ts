import { getDb, type Db } from "../../db/index.ts";
import { meTrabe } from "../../db/schema.ts";
import { registrarEvento } from "../events/index.ts";
import { esUuid } from "../progress/index.ts";
import type { RetoRef } from "../unlock/tipos.ts";
import { MAX_TEXTO_ME_TRABE, MOTIVOS_ME_TRABE, type MotivoMeTrabe } from "./motivos.ts";

export { MAX_TEXTO_ME_TRABE, MOTIVOS_ME_TRABE, MOTIVO_LABEL, type MotivoMeTrabe } from "./motivos.ts";

export type ResultadoMeTrabe =
  | { ok: true; creado: boolean }
  | { ok: false; motivo: "intento_invalido" | "paso_desconocido" | "motivo_invalido" | "texto_muy_largo" };

/**
 * "Me trabé" (I21): persona + reto + paso + motivo + hora, NUNCA anónimo (los cuatro son NOT NULL
 * en la base y aquí se exigen antes de insertar). Un doble clic del mismo intento deja una fila y
 * un evento `me_trabe`. Ger lo ve en Admin · Personas.
 */
export async function registrarMeTrabe(
  entrada: { userId: string; reto: RetoRef; pasoId: string; motivo: string; texto?: string | null; intento: string },
  db: Db = getDb(),
): Promise<ResultadoMeTrabe> {
  const { userId, reto, pasoId, intento } = entrada;
  if (!esUuid(intento)) return { ok: false, motivo: "intento_invalido" };
  if (!reto.pasos.some((p) => p.id === pasoId)) return { ok: false, motivo: "paso_desconocido" };
  if (!(MOTIVOS_ME_TRABE as readonly string[]).includes(entrada.motivo)) return { ok: false, motivo: "motivo_invalido" };
  const motivo = entrada.motivo as MotivoMeTrabe;
  const texto = entrada.texto?.trim() || null;
  if (texto && texto.length > MAX_TEXTO_ME_TRABE) return { ok: false, motivo: "texto_muy_largo" };

  return db.transaction(async (tx) => {
    const insertadas = await tx
      .insert(meTrabe)
      .values({ userId, retoSlug: reto.slug, pasoId, motivo, texto, intento })
      .onConflictDoNothing({ target: meTrabe.intento })
      .returning({ id: meTrabe.id });
    if (insertadas.length === 0) return { ok: true as const, creado: false };
    await registrarEvento(
      {
        tipo: "me_trabe",
        userId,
        retoId: reto.id,
        retoVersion: reto.version,
        pasoId,
        props: { motivo, texto },
        idempotencyKey: `me_trabe:${userId}:${intento}`,
      },
      tx as unknown as Db,
    );
    return { ok: true as const, creado: true };
  });
}
