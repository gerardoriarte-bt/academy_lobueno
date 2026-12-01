import { eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "../../db/index.ts";
import { desbloqueosManuales, entregas, progresoPasos, users } from "../../db/schema.ts";
import { getRetos } from "../content/retos.ts";
import { aMeta, type RetoMeta } from "../content/tipos.ts";
import { registrarEvento } from "../events/index.ts";
import type { EstadoReto, InfoReto, RetoRef } from "./tipos.ts";

export type { EstadoReto, InfoReto, RetoRef } from "./tipos.ts";

/** Los datos de una persona que alimentan el desbloqueo. */
export type DatosDeProgreso = {
  /** ids de los retos con AL MENOS una entrega enviada (cualquier estado: pedir ajuste no re-bloquea, I7). */
  entregados: Set<string>;
  /** ids de retos desbloqueados a mano por el superadmin. */
  desbloqueados: Set<string>;
  /** reto -> ids de pasos hechos. */
  pasosHechos: Map<string, Set<string>>;
};

export const datosVacios = (): DatosDeProgreso => ({
  entregados: new Set(),
  desbloqueados: new Set(),
  pasosHechos: new Map(),
});

export function retosDelCatalogo(): RetoMeta[] {
  return getRetos().map(aMeta);
}

/**
 * LA regla de desbloqueo (I4, I7), pura y sin cliente: se abre de a uno, en orden (D1).
 * - Borrador: «Próximamente», no se abre.
 * - El primero del recorrido está abierto.
 * - El reto N+1 se abre cuando el N tiene una entrega enviada, o por desbloqueo manual.
 * - Las ramas por área se abren al terminar todo el tronco común.
 */
export function calcularEstados(retos: RetoRef[], datos: DatosDeProgreso): Map<string, InfoReto> {
  const resultado = new Map<string, InfoReto>();
  const ordenados = [...retos].sort((a, b) => a.orden - b.orden);
  const tronco = ordenados.filter((r) => r.recorrido === "tronco-comun");

  for (const reto of retos) {
    if (reto.estado === "borrador") {
      resultado.set(reto.id, { estado: "proximamente" });
      continue;
    }
    if (datos.entregados.has(reto.id)) {
      resultado.set(reto.id, { estado: "completado" });
      continue;
    }
    const anteriores = ordenados.filter((r) => r.recorrido === reto.recorrido && r.orden < reto.orden);
    const previoDeOrden = anteriores.at(-1);
    let faltante: RetoRef | undefined;
    if (previoDeOrden && !datos.entregados.has(previoDeOrden.id)) faltante = previoDeOrden;
    if (!faltante && reto.recorrido !== "tronco-comun") {
      faltante = tronco.find((t) => !datos.entregados.has(t.id));
    }
    const abierto = !faltante || datos.desbloqueados.has(reto.id);
    if (!abierto) {
      resultado.set(reto.id, { estado: "bloqueado", previo: faltante });
    } else {
      const conAvance = (datos.pasosHechos.get(reto.id)?.size ?? 0) > 0;
      resultado.set(reto.id, { estado: conAvance ? "en-curso" : "disponible" });
    }
  }
  return resultado;
}

/** Carga, para varias personas a la vez, lo que alimenta el desbloqueo y el progreso. */
export async function cargarDatos(userIds: string[], db: Db = getDb()): Promise<Map<string, DatosDeProgreso>> {
  const porUsuario = new Map<string, DatosDeProgreso>(userIds.map((id) => [id, datosVacios()]));
  if (userIds.length === 0) return porUsuario;
  const [filasEntregas, filasDesbloqueos, filasPasos] = await Promise.all([
    db.select({ u: entregas.userId, r: entregas.retoSlug }).from(entregas).where(inArray(entregas.userId, userIds)),
    db
      .select({ u: desbloqueosManuales.userId, r: desbloqueosManuales.retoSlug })
      .from(desbloqueosManuales)
      .where(inArray(desbloqueosManuales.userId, userIds)),
    db
      .select({ u: progresoPasos.userId, r: progresoPasos.retoSlug, p: progresoPasos.pasoId })
      .from(progresoPasos)
      .where(inArray(progresoPasos.userId, userIds)),
  ]);
  for (const f of filasEntregas) porUsuario.get(f.u)?.entregados.add(f.r);
  for (const f of filasDesbloqueos) porUsuario.get(f.u)?.desbloqueados.add(f.r);
  for (const f of filasPasos) {
    const mapa = porUsuario.get(f.u)?.pasosHechos;
    if (!mapa) continue;
    if (!mapa.has(f.r)) mapa.set(f.r, new Set());
    mapa.get(f.r)!.add(f.p);
  }
  return porUsuario;
}

export async function estadosDe(
  userId: string,
  retos: RetoRef[] = retosDelCatalogo(),
  db: Db = getDb(),
): Promise<{ estados: Map<string, InfoReto>; datos: DatosDeProgreso }> {
  const datos = (await cargarDatos([userId], db)).get(userId)!;
  return { estados: calcularEstados(retos, datos), datos };
}

export type AccesoReto<R extends RetoRef = RetoRef> =
  | { ok: true; reto: R; estado: EstadoReto }
  | { ok: false; motivo: "no_existe" }
  | { ok: false; motivo: "proximamente" | "bloqueado"; reto: R; previo?: R };

/**
 * EL gate de un reto (I4): lo usan la página y cada endpoint de /api/retos/*. Se decide en el
 * servidor con la base; el candado de la tarjeta del catálogo solo refleja esto.
 */
export async function puedeAbrir<R extends RetoRef = RetoMeta>(
  userId: string,
  retoSlug: string,
  retos: R[] = retosDelCatalogo() as unknown as R[],
  db: Db = getDb(),
): Promise<AccesoReto<R>> {
  const reto = retos.find((r) => r.slug === retoSlug);
  if (!reto) return { ok: false, motivo: "no_existe" };
  const { estados } = await estadosDe(userId, retos, db);
  const info = estados.get(reto.id)!;
  if (info.estado === "proximamente") return { ok: false, motivo: "proximamente", reto };
  if (info.estado === "bloqueado") return { ok: false, motivo: "bloqueado", reto, previo: info.previo as R | undefined };
  return { ok: true, reto, estado: info.estado };
}

/**
 * Gate de un reto para una PERSONA concreta. D7 (2026-12-01): el superadmin abre cualquier reto
 * que exista, también `borrador` (vista previa), sin desbloqueo manual. Un participante pasa por
 * `puedeAbrir` y sus reglas (I4) sin excepción.
 */
export async function puedeAbrirPara<R extends RetoRef = RetoMeta>(
  usuario: { id: string; rol: string },
  retoSlug: string,
  retos: R[] = retosDelCatalogo() as unknown as R[],
  db: Db = getDb(),
): Promise<AccesoReto<R>> {
  if (usuario.rol === "superadmin") {
    const reto = retos.find((r) => r.slug === retoSlug);
    return reto ? { ok: true, reto, estado: "disponible" } : { ok: false, motivo: "no_existe" };
  }
  return puedeAbrir(usuario.id, retoSlug, retos, db);
}

export type ResultadoDesbloqueo =
  | { ok: true; yaEstaba: boolean }
  | { ok: false; motivo: "persona_no_existe" | "reto_no_existe" | "reto_no_disponible" };

/**
 * Desbloqueo manual del superadmin (I7): una fila + el evento `desbloqueo_manual`, en una sola
 * transacción. Repetirlo no duplica nada. El que llama ya validó que `adminId` es superadmin.
 */
export async function desbloquearManualmente(
  entrada: { adminId: string; userId: string; retoSlug: string },
  retos: RetoRef[] = retosDelCatalogo(),
  db: Db = getDb(),
): Promise<ResultadoDesbloqueo> {
  const reto = retos.find((r) => r.slug === entrada.retoSlug);
  if (!reto) return { ok: false, motivo: "reto_no_existe" };
  if (reto.estado === "borrador") return { ok: false, motivo: "reto_no_disponible" };
  const [persona] = await db.select({ id: users.id }).from(users).where(eq(users.id, entrada.userId)).limit(1);
  if (!persona) return { ok: false, motivo: "persona_no_existe" };

  return db.transaction(async (tx) => {
    const insertadas = await tx
      .insert(desbloqueosManuales)
      .values({ userId: entrada.userId, retoSlug: reto.slug, adminId: entrada.adminId })
      .onConflictDoNothing({ target: [desbloqueosManuales.userId, desbloqueosManuales.retoSlug] })
      .returning({ id: desbloqueosManuales.id });
    if (insertadas.length === 0) return { ok: true as const, yaEstaba: true };
    await registrarEvento(
      {
        tipo: "desbloqueo_manual",
        userId: entrada.userId,
        retoId: reto.id,
        retoVersion: reto.version,
        props: { admin_id: entrada.adminId },
        // Un desbloqueo por (persona, reto): la fila única ya lo garantiza; la clave lo refleja.
        idempotencyKey: `desbloqueo_manual:${entrada.userId}:${reto.id}`,
      },
      tx as unknown as Db,
    );
    return { ok: true as const, yaEstaba: false };
  });
}
