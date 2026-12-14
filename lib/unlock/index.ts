import { eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "../../db/index.ts";
import {
  aperturasRetos,
  caminosElegidos,
  desbloqueosManuales,
  entregas,
  progresoPasos,
  users,
} from "../../db/schema.ts";
import { getRetos } from "../content/retos.ts";
import { aMeta, type RetoMeta } from "../content/tipos.ts";
import { registrarEvento } from "../events/index.ts";
import { retosVigentesMeta } from "../verificacion/index.ts";
import type { EstadoReto, InfoReto, RetoRef } from "./tipos.ts";

export type { EstadoReto, InfoReto, RetoRef } from "./tipos.ts";

/** Los datos de una persona que alimentan el desbloqueo. */
export type DatosDeProgreso = {
  /** ids de los retos con AL MENOS una entrega enviada (cualquier estado: pedir ajuste no re-bloquea, I7). */
  entregados: Set<string>;
  /** ids de retos desbloqueados a mano por el superadmin. */
  desbloqueados: Set<string>;
  /** ids de retos que la persona YA tenía abiertos (D15, I27): agregar o reordenar retos no los vuelve a bloquear. */
  abiertos: Set<string>;
  /** reto -> ids de pasos hechos. */
  pasosHechos: Map<string, Set<string>>;
  /** reto -> camino elegido (D13). */
  caminos: Map<string, string>;
};

export const datosVacios = (): DatosDeProgreso => ({
  entregados: new Set(),
  desbloqueados: new Set(),
  abiertos: new Set(),
  pasosHechos: new Map(),
  caminos: new Map(),
});

/**
 * Los retos tal como dice el MDX, SIN lo verificado en la plataforma (D18): un `pendiente` sigue cerrado.
 * Es solo para pruebas y para código que ya recibe la lista; los gates usan `retosVigentesMeta()` en cada
 * pedido (I28). Si algún camino se quedara con esta, falla «cerrado» (Próximamente), nunca abre.
 */
export function retosDelCatalogo(): RetoMeta[] {
  return getRetos().map(aMeta);
}

/** Clave del recorrido en el que se desbloquea en orden: el tronco común, o una ruta (D12). */
const grupoDe = (r: Pick<RetoRef, "recorrido" | "ruta">) => (r.recorrido === "ruta" ? `ruta:${r.ruta ?? ""}` : "tronco-comun");

/**
 * LA regla de desbloqueo (I4, I7, D12, D14, D15), pura y sin cliente:
 * - Borrador / `verificado: pendiente`: «Próximamente», no se abre.
 * - Dentro de un recorrido (el tronco común, o cada ruta) se abre de a uno, en orden (D1): el reto N+1
 *   se abre cuando el anterior que bloquea tiene una entrega enviada, o por desbloqueo manual.
 * - Un reto con `bloquea: false` (D14) no frena lo siguiente y queda abierto cuando se abre su recorrido.
 * - Todas las rutas se abren juntas al terminar los retos que bloquean del tronco común (D12).
 * - D15: un reto que la persona ya tenía abierto (`datos.abiertos`) no se vuelve a bloquear aunque se
 *   inserte o reordene otro antes.
 */
export function calcularEstados(retos: RetoRef[], datos: DatosDeProgreso): Map<string, InfoReto> {
  const resultado = new Map<string, InfoReto>();
  const ordenados = [...retos].sort((a, b) => a.orden - b.orden);
  const bloquea = (r: RetoRef) => r.bloquea !== false;
  const troncoQueBloquea = ordenados.filter((r) => r.recorrido === "tronco-comun" && bloquea(r));

  for (const reto of retos) {
    if (reto.estado === "borrador") {
      resultado.set(reto.id, { estado: "proximamente" });
      continue;
    }
    if (datos.entregados.has(reto.id)) {
      resultado.set(reto.id, { estado: "completado" });
      continue;
    }
    let faltante: RetoRef | undefined;
    if (bloquea(reto)) {
      const previo = ordenados.filter((r) => grupoDe(r) === grupoDe(reto) && r.orden < reto.orden && bloquea(r)).at(-1);
      if (previo && !datos.entregados.has(previo.id)) faltante = previo;
    }
    // Todas las rutas se abren al terminar el tronco común, también sus retos que no bloquean (D14).
    if (!faltante && reto.recorrido === "ruta") {
      faltante = troncoQueBloquea.find((t) => !datos.entregados.has(t.id));
    }
    const abierto = !faltante || datos.desbloqueados.has(reto.id) || datos.abiertos.has(reto.id);
    if (!abierto) {
      resultado.set(reto.id, { estado: "bloqueado", previo: faltante });
    } else {
      const conAvance = (datos.pasosHechos.get(reto.id)?.size ?? 0) > 0;
      resultado.set(reto.id, { estado: conAvance ? "en-curso" : "disponible" });
    }
  }
  return resultado;
}

/**
 * Orden de lectura del catálogo: el tronco común primero y después cada ruta (en el orden en que
 * llegan), cada una por su `orden`. Sirve para «el reto en el que va la persona».
 */
export function ordenCatalogo<R extends Pick<RetoRef, "recorrido" | "ruta" | "orden">>(retos: R[]): R[] {
  const rutas = [...new Set(retos.filter((r) => r.recorrido === "ruta").map((r) => r.ruta ?? ""))];
  const posicion = (r: R) => (r.recorrido === "tronco-comun" ? -1 : rutas.indexOf(r.ruta ?? ""));
  return [...retos].sort((a, b) => posicion(a) - posicion(b) || a.orden - b.orden);
}

/** Qué falta para abrir un reto bloqueado, en palabras de la persona. */
export function textoQueFalta(reto: Pick<RetoRef, "recorrido">, previo?: Pick<RetoRef, "recorrido" | "orden">): string {
  if (!previo) return "Termina el reto anterior para abrirlo.";
  return previo.recorrido === reto.recorrido
    ? `Termina el reto ${previo.orden} para abrirlo.`
    : `Termina el reto ${previo.orden} del tronco común para abrirlo.`;
}

/** El reto que se abre al entregar este: el siguiente que bloquea de su recorrido, si ya está publicado. */
export function siguienteDe<R extends RetoRef>(retos: R[], reto: RetoRef): R | undefined {
  const siguiente = retos
    .filter((r) => grupoDe(r) === grupoDe(reto) && r.orden > reto.orden && r.bloquea !== false)
    .sort((a, b) => a.orden - b.orden)[0];
  return siguiente?.estado === "publicado" ? siguiente : undefined;
}

/** Carga, para varias personas a la vez, lo que alimenta el desbloqueo y el progreso. */
export async function cargarDatos(userIds: string[], db: Db = getDb()): Promise<Map<string, DatosDeProgreso>> {
  const porUsuario = new Map<string, DatosDeProgreso>(userIds.map((id) => [id, datosVacios()]));
  if (userIds.length === 0) return porUsuario;
  const [filasEntregas, filasDesbloqueos, filasPasos, filasAperturas, filasCaminos] = await Promise.all([
    db.select({ u: entregas.userId, r: entregas.retoSlug }).from(entregas).where(inArray(entregas.userId, userIds)),
    db
      .select({ u: desbloqueosManuales.userId, r: desbloqueosManuales.retoSlug })
      .from(desbloqueosManuales)
      .where(inArray(desbloqueosManuales.userId, userIds)),
    db
      .select({ u: progresoPasos.userId, r: progresoPasos.retoSlug, p: progresoPasos.pasoId })
      .from(progresoPasos)
      .where(inArray(progresoPasos.userId, userIds)),
    db
      .select({ u: aperturasRetos.userId, r: aperturasRetos.retoSlug })
      .from(aperturasRetos)
      .where(inArray(aperturasRetos.userId, userIds)),
    db
      .select({ u: caminosElegidos.userId, r: caminosElegidos.retoSlug, c: caminosElegidos.camino })
      .from(caminosElegidos)
      .where(inArray(caminosElegidos.userId, userIds)),
  ]);
  for (const f of filasEntregas) porUsuario.get(f.u)?.entregados.add(f.r);
  for (const f of filasDesbloqueos) porUsuario.get(f.u)?.desbloqueados.add(f.r);
  for (const f of filasAperturas) porUsuario.get(f.u)?.abiertos.add(f.r);
  for (const f of filasCaminos) porUsuario.get(f.u)?.caminos.set(f.r, f.c);
  for (const f of filasPasos) {
    const mapa = porUsuario.get(f.u)?.pasosHechos;
    if (!mapa) continue;
    if (!mapa.has(f.r)) mapa.set(f.r, new Set());
    mapa.get(f.r)!.add(f.p);
  }
  return porUsuario;
}

/**
 * D15 / I27: guarda (una vez, idempotente) cada reto que la regla acaba de abrir para esta persona y
 * emite `reto_desbloqueado`. Después, `calcularEstados` lo respeta aunque cambie el orden del contenido.
 * Devuelve los slugs recién guardados.
 */
export async function registrarAperturas(
  userId: string,
  retos: RetoRef[],
  estados: Map<string, InfoReto>,
  datos: DatosDeProgreso,
  db: Db = getDb(),
): Promise<string[]> {
  const nuevos = retos.filter((r) => {
    const e = estados.get(r.id)?.estado;
    return (e === "disponible" || e === "en-curso" || e === "completado") && !datos.abiertos.has(r.slug);
  });
  if (nuevos.length === 0) return [];
  const guardados: string[] = [];
  await db.transaction(async (tx) => {
    for (const reto of nuevos) {
      const insertadas = await tx
        .insert(aperturasRetos)
        .values({ userId, retoSlug: reto.slug })
        .onConflictDoNothing({ target: [aperturasRetos.userId, aperturasRetos.retoSlug] })
        .returning({ id: aperturasRetos.id });
      if (insertadas.length === 0) continue;
      guardados.push(reto.slug);
      await registrarEvento(
        {
          tipo: "reto_desbloqueado",
          userId,
          retoId: reto.id,
          retoVersion: reto.version,
          // Una apertura por (persona, reto): la fila única ya lo garantiza; la clave lo refleja.
          idempotencyKey: `reto_desbloqueado:${userId}:${reto.id}`,
        },
        tx as unknown as Db,
      );
    }
  });
  for (const slug of guardados) datos.abiertos.add(slug);
  return guardados;
}

export async function estadosDe(
  userId: string,
  retosDados?: RetoRef[],
  db: Db = getDb(),
): Promise<{ estados: Map<string, InfoReto>; datos: DatosDeProgreso }> {
  // I28: sin lista explícita, los retos vigentes (MDX + verificación en la plataforma) de ESTE pedido.
  const retos = retosDados ?? (await retosVigentesMeta(db));
  const datos = (await cargarDatos([userId], db)).get(userId)!;
  const estados = calcularEstados(retos, datos);
  await registrarAperturas(userId, retos, estados, datos, db);
  return { estados, datos };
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
  retosDados?: R[],
  db: Db = getDb(),
): Promise<AccesoReto<R>> {
  const retos = retosDados ?? ((await retosVigentesMeta(db)) as unknown as R[]);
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
  retosDados?: R[],
  db: Db = getDb(),
): Promise<AccesoReto<R>> {
  const retos = retosDados ?? ((await retosVigentesMeta(db)) as unknown as R[]);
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
  retosDados?: RetoRef[],
  db: Db = getDb(),
): Promise<ResultadoDesbloqueo> {
  const retos = retosDados ?? (await retosVigentesMeta(db));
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
