import { eq } from "drizzle-orm";
import { getDb, type Db } from "../../db/index.ts";
import { entregas } from "../../db/schema.ts";
import { esUuid } from "../progress/index.ts";
import { urlFirmada } from "../storage/index.ts";

/** Quién pide leer. El rol sale de la sesión, que se vuelve a leer de la base en cada request (I22). */
export type Lector = { id: string; rol: "participante" | "superadmin" };

export type EntregaLeida = {
  id: string;
  userId: string;
  retoSlug: string;
  tipo: "imagen" | "link" | "texto";
  estado: "enviada" | "aprobada" | "ajuste_pedido";
  /** Texto o link tal como se guardó (sin procesar: el que lo muestra lo escapa). Vacío si es imagen. */
  contenido: string;
  /** Clave del objeto en el bucket (solo imágenes). Nunca sale de este módulo hacia el cliente. */
  claveArchivo: string | null;
  comentario: string | null;
  entregaAnteriorId: string | null;
  creadaEn: Date;
  revisadaEn: Date | null;
};

export type LecturaEntrega = { ok: true; entrega: EntregaLeida } | { ok: false; motivo: "no_existe" };

/**
 * ÚNICA puerta de lectura de una entrega por id (I3). La ve su dueño o el superadmin; para
 * cualquier otra persona la entrega «no existe» (404, sin confirmar que el id es real).
 * Los endpoints `/api/entregas/:id` y `/api/entregas/:id/archivo` pasan SIEMPRE por aquí.
 */
export async function leerEntregaAutorizada(lector: Lector, id: string, db: Db = getDb()): Promise<LecturaEntrega> {
  if (!esUuid(id)) return { ok: false, motivo: "no_existe" };
  const [f] = await db.select().from(entregas).where(eq(entregas.id, id)).limit(1);
  if (!f) return { ok: false, motivo: "no_existe" };
  if (f.userId !== lector.id && lector.rol !== "superadmin") return { ok: false, motivo: "no_existe" };
  return {
    ok: true,
    entrega: {
      id: f.id,
      userId: f.userId,
      retoSlug: f.retoSlug,
      tipo: f.tipo,
      estado: f.estado,
      contenido: f.tipo === "imagen" ? "" : f.contenido,
      claveArchivo: f.tipo === "imagen" ? f.contenido : null,
      comentario: f.comentario,
      entregaAnteriorId: f.entregaAnteriorId,
      creadaEn: f.creadaEn,
      revisadaEn: f.revisadaEn,
    },
  };
}

/** URL firmada de vida corta para una captura que `lector` ya puede ver (D4, I19). */
export async function urlDeCaptura(lector: Lector, id: string, db: Db = getDb()) {
  const r = await leerEntregaAutorizada(lector, id, db);
  if (!r.ok) return r;
  if (!r.entrega.claveArchivo) return { ok: false as const, motivo: "no_es_imagen" as const };
  return { ok: true as const, url: await urlFirmada(r.entrega.claveArchivo) };
}
