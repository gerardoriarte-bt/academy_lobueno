import { and, desc, eq } from "drizzle-orm";
import { getDb, type Db } from "../../db/index.ts";
import { entregas } from "../../db/schema.ts";
import { registrarEvento } from "../events/index.ts";
import { esUuid } from "../progress/index.ts";
import { borrarObjeto, guardarObjeto } from "../storage/index.ts";
import type { RetoRef } from "../unlock/tipos.ts";
import { EXTENSION_POR_FORMATO, validarYLimpiarImagen } from "./imagen.ts";
import { linkHttpsValido } from "./link.ts";

export const MAX_TEXTO_ENTREGA = 5000;

export type MotivoEntregaRechazada =
  | "intento_invalido"
  | "vacia"
  | "muy_larga"
  | "link_invalido"
  | "archivo_requerido"
  | "archivo_muy_grande"
  | "formato_no_permitido"
  | "archivo_danado"
  | "impacto_invalido"
  | "storage_no_disponible";

export type ResultadoEntrega = { ok: true; creada: boolean } | { ok: false; motivo: MotivoEntregaRechazada };

export { linkHttpsValido };

type RetoParaEntrega = RetoRef & {
  entrega: { tipo: "imagen" | "link" | "texto"; pregunta?: { texto: string; tipo: "numero" | "texto" } };
};

export const MAX_TEXTO_IMPACTO = 500;

/**
 * Respuesta a la pregunta de impacto del reto (opcional). Vacía = no respondió. `numero` acepta un
 * número no negativo (coma o punto decimal) y se guarda normalizado; `texto`, hasta 500 caracteres.
 */
export function normalizarImpacto(
  pregunta: { tipo: "numero" | "texto" },
  bruto: string | undefined,
): { ok: true; valor: string | null } | { ok: false } {
  const t = (bruto ?? "").trim();
  if (!t) return { ok: true, valor: null };
  if (pregunta.tipo === "numero") {
    if (!/^\d{1,6}(?:[.,]\d{1,2})?$/.test(t)) return { ok: false };
    return { ok: true, valor: t.replace(",", ".") };
  }
  return t.length > MAX_TEXTO_IMPACTO ? { ok: false } : { ok: true, valor: t };
}

/**
 * Envía la entrega de un reto. El tipo lo manda el RETO, no el cliente. `contenido` es el texto
 * o el link; para `imagen` va el archivo (`archivo`).
 *
 * Idempotente (I5): doble clic, reintento o dos pestañas dejan UNA entrega y UN evento
 * `entrega_enviada`. Si la última entrega está `enviada` o `aprobada` no se crea otra; solo tras
 * «pedir ajuste» se crea una NUEVA vinculada a la anterior, sin tocarla (I20).
 * Una imagen se valida por contenido, se le quitan los metadatos y se guarda en el bucket
 * privado con una clave única por subida (I19, I20).
 */
export async function enviarEntrega(
  entrada: {
    userId: string;
    reto: RetoParaEntrega;
    contenido?: string;
    archivo?: Uint8Array | null;
    intento: string;
    /** Respuesta a `reto.entrega.pregunta`, si el reto la tiene. */
    impacto?: string;
  },
  db: Db = getDb(),
): Promise<ResultadoEntrega> {
  const { userId, reto, intento } = entrada;
  if (!esUuid(intento)) return { ok: false, motivo: "intento_invalido" };
  const tipo = reto.entrega.tipo;

  const pregunta = reto.entrega.pregunta;
  let impacto: string | null = null;
  if (pregunta) {
    const n = normalizarImpacto(pregunta, entrada.impacto);
    if (!n.ok) return { ok: false, motivo: "impacto_invalido" };
    impacto = n.valor;
  }

  let contenido = (entrada.contenido ?? "").trim();
  let imagen: { clave: string; mime: string; bytes: Uint8Array } | null = null;

  if (tipo === "imagen") {
    if (!entrada.archivo) return { ok: false, motivo: "archivo_requerido" };
    const v = validarYLimpiarImagen(entrada.archivo);
    if (!v.ok) {
      return {
        ok: false,
        motivo: v.motivo === "vacia" ? "archivo_requerido" : v.motivo === "muy_grande" ? "archivo_muy_grande" : v.motivo,
      };
    }
    // Clave ÚNICA por subida: nunca se sobrescribe el objeto de una entrega existente (I20), ni siquiera
    // reintentando el mismo intento. Si la subida resulta duplicada, el objeto se borra al final.
    imagen = { clave: `entregas/${userId}/${crypto.randomUUID()}.${EXTENSION_POR_FORMATO[v.formato]}`, mime: v.mime, bytes: v.bytes };
    contenido = imagen.clave;
  } else {
    if (!contenido) return { ok: false, motivo: "vacia" };
    if (contenido.length > MAX_TEXTO_ENTREGA) return { ok: false, motivo: "muy_larga" };
    if (tipo === "link") {
      const https = linkHttpsValido(contenido);
      if (!https) return { ok: false, motivo: "link_invalido" };
      contenido = https;
    }
  }

  // El chequeo de «ya hay una entrega vigente» vive SOLO dentro de la transacción (una única
  // fuente de verdad). Si resulta duplicada, el objeto recién subido se borra al final.
  if (imagen) {
    try {
      await guardarObjeto(imagen.clave, imagen.bytes, imagen.mime);
    } catch (e) {
      console.error("No se pudo guardar la captura en el almacenamiento:", e instanceof Error ? e.message : e);
      return { ok: false, motivo: "storage_no_disponible" };
    }
  }

  const r = await db.transaction(async (tx) => {
    const ultima = await ultimaEntrega(tx as unknown as Db, userId, reto.slug);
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
        impactoPregunta: pregunta && impacto !== null ? pregunta.texto : null,
        impactoRespuesta: impacto,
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

  // Carrera perdida: el objeto subido quedó huérfano. Se borra, salvo que sea el de una fila
  // existente (mismo intento reintentado).
  if (imagen && r.ok && !r.creada) {
    const [dueña] = await db
      .select({ id: entregas.id })
      .from(entregas)
      .where(eq(entregas.contenido, imagen.clave))
      .limit(1);
    if (!dueña) await borrarObjeto(imagen.clave).catch(() => {});
  }
  return r;
}

async function ultimaEntrega(db: Db, userId: string, retoSlug: string) {
  const [fila] = await db
    .select({ id: entregas.id, estado: entregas.estado })
    .from(entregas)
    .where(and(eq(entregas.userId, userId), eq(entregas.retoSlug, retoSlug)))
    .orderBy(desc(entregas.creadaEn), desc(entregas.id))
    .limit(1);
  return fila ?? null;
}

/** Lo que la PERSONA ve de su entrega más reciente en un reto (estado y comentario de Ger incluidos). */
export type EntregaVista = {
  id: string;
  tipo: "imagen" | "link" | "texto";
  estado: "enviada" | "aprobada" | "ajuste_pedido";
  /** Texto o link. Para una imagen va vacío: se pide por `/api/entregas/:id/archivo`. */
  contenido: string;
  comentario: string | null;
  creadaEn: Date;
  revisadaEn: Date | null;
};

/** La entrega vigente de una persona en un reto (la más reciente). Siempre acotada a SU `userId`. */
export async function entregaVigente(userId: string, retoSlug: string, db: Db = getDb()): Promise<EntregaVista | null> {
  const [f] = await db
    .select()
    .from(entregas)
    .where(and(eq(entregas.userId, userId), eq(entregas.retoSlug, retoSlug)))
    .orderBy(desc(entregas.creadaEn), desc(entregas.id))
    .limit(1);
  if (!f) return null;
  return {
    id: f.id,
    tipo: f.tipo,
    estado: f.estado,
    contenido: f.tipo === "imagen" ? "" : f.contenido,
    comentario: f.comentario,
    creadaEn: f.creadaEn,
    revisadaEn: f.revisadaEn,
  };
}
