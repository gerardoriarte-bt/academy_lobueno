import { and, asc, desc, eq } from "drizzle-orm";
import { getDb, type Db } from "../../db/index.ts";
import { nivelacionTomas } from "../../db/schema.ts";
import { AREAS, type Area } from "../content/taxonomia.ts";
import { registrarEvento } from "../events/index.ts";
import { CUESTIONARIO_VERSION, type Respuestas, type ValorRespuesta } from "./cuestionario.ts";
import { calcularNivel, SCORING_VERSION, type Nivel } from "./score.ts";

export type Toma = {
  id: string;
  userId: string;
  toma: number;
  respuestas: Record<string, ValorRespuesta>;
  cuestionarioVersion: string;
  scoringVersion: string;
  nivel: Nivel;
  uso: number;
  criterio: number;
  area: Area | null;
  creadaEn: Date;
};

type Fila = typeof nivelacionTomas.$inferSelect;

const aToma = (f: Fila): Toma => ({
  ...f,
  nivel: f.nivel as Nivel,
  area: (AREAS as readonly string[]).includes(f.area ?? "") ? (f.area as Area) : null,
});

/** D8: E1 → área de la taxonomía; «Otra» no tiene rama (nulo). */
export function areaDeE1(e1: string | undefined): Area | null {
  return (AREAS as readonly string[]).includes(e1 ?? "") ? (e1 as Area) : null;
}

/** La toma 1 de una persona (la línea base), o null si todavía no la ha hecho. */
export async function obtenerToma1(userId: string, db: Db = getDb()): Promise<Toma | null> {
  const [fila] = await db
    .select()
    .from(nivelacionTomas)
    .where(and(eq(nivelacionTomas.userId, userId), eq(nivelacionTomas.toma, 1)))
    .limit(1);
  return fila ? aToma(fila) : null;
}

/**
 * EL gate de la nivelación (I18): sin una toma 1 COMPLETA guardada no se ve el catálogo, el
 * inicio ni los retos. Un borrador a medias nunca llega a la base, así que no cuenta.
 */
export async function tieneToma1(userId: string, db: Db = getDb()): Promise<boolean> {
  return (await obtenerToma1(userId, db)) !== null;
}

/**
 * Área de la persona (D8, D12): sale de E1 de su toma MÁS RECIENTE. Nulo si no ha respondido o si
 * eligió «Otra». Solo sirve para destacar rutas y ejemplos recomendados: no limita nada (D12).
 */
export async function areaDe(userId: string, db: Db = getDb()): Promise<Area | null> {
  const [fila] = await db
    .select({ area: nivelacionTomas.area })
    .from(nivelacionTomas)
    .where(eq(nivelacionTomas.userId, userId))
    .orderBy(desc(nivelacionTomas.toma))
    .limit(1);
  return fila ? areaDeE1(fila.area ?? undefined) : null;
}

export type ResultadoToma = { toma: Toma; creada: boolean };

/**
 * Guarda la TOMA 1 (TODO: re-tomas 2 y 3, recomendación de ruta y vista agregada quedan fuera del piloto).
 * - Inmutable (I11): `INSERT … ON CONFLICT DO NOTHING`. Nunca un upsert ni un update. Si la toma 1 ya
 *   existe (doble clic, dos pestañas, otro intento con respuestas distintas) se devuelve la que
 *   está guardada y NO se toca. La base además rechaza cualquier UPDATE/DELETE (trigger).
 * - Guarda las respuestas crudas y las versiones del cuestionario y del scoring (I18).
 * - Emite `nivelacion_completada` UNA vez, en la misma transacción que la fila (I17).
 * `respuestas` ya vienen validadas (`validarRespuestas`).
 */
export async function registrarToma1(
  userId: string,
  respuestas: Respuestas,
  db: Db = getDb(),
): Promise<ResultadoToma> {
  const { nivel, uso, criterio } = calcularNivel(respuestas);
  return db.transaction(async (tx) => {
    const insertadas = await tx
      .insert(nivelacionTomas)
      .values({
        userId,
        toma: 1,
        respuestas: respuestas as unknown as Record<string, ValorRespuesta>,
        cuestionarioVersion: CUESTIONARIO_VERSION,
        scoringVersion: SCORING_VERSION,
        nivel,
        uso,
        criterio,
        area: areaDeE1(respuestas.E1),
      })
      .onConflictDoNothing({ target: [nivelacionTomas.userId, nivelacionTomas.toma] })
      .returning();
    if (insertadas.length === 0) {
      const existente = await obtenerToma1(userId, tx as unknown as Db);
      if (!existente) throw new Error("La toma 1 existe pero no se pudo leer.");
      return { toma: existente, creada: false };
    }
    await registrarEvento(
      {
        tipo: "nivelacion_completada",
        userId,
        // No va el texto libre (E16) ni las respuestas: solo lo que pide docs/admin-metricas.md §4.
        props: { toma: 1, nivel, uso, criterio },
        idempotencyKey: `nivelacion_completada:${userId}:1`,
      },
      tx as unknown as Db,
    );
    return { toma: aToma(insertadas[0]), creada: true };
  });
}

/**
 * Recalcula el nivel desde las respuestas crudas guardadas (I18). Es lo que permite comparar dos
 * tomas con el MISMO scoring aunque los umbrales hayan cambiado desde que se guardaron.
 */
export function nivelRecalculado(toma: Pick<Toma, "respuestas">, umbrales?: Parameters<typeof calcularNivel>[1]) {
  return calcularNivel(toma.respuestas as Partial<Respuestas>, umbrales);
}

/** Todas las tomas de una persona (más antigua primero). Solo para su dueña o el superadmin (I3). */
export async function tomasDe(userId: string, db: Db = getDb()): Promise<Toma[]> {
  const filas = await db
    .select()
    .from(nivelacionTomas)
    .where(eq(nivelacionTomas.userId, userId))
    .orderBy(asc(nivelacionTomas.toma));
  return filas.map(aToma);
}

export const FRASE_NIVEL: Record<Nivel, { titulo: string; frase: string }> = {
  1: { titulo: "Inicial", frase: "Estás empezando: arrancamos por lo básico." },
  2: { titulo: "Intermedio", frase: "Ya usas la IA: vamos a darle más método y más criterio." },
  3: { titulo: "Avanzado", frase: "Ya la usas con criterio: vamos a llevarla a tareas más grandes." },
};
