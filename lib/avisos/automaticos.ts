import { count, inArray, ne, sql } from "drizzle-orm";
import { getDb, type Db } from "../../db/index.ts";
import { avisos } from "../../db/schema.ts";
import type { RetoMeta } from "../content/tipos.ts";
import { retosVigentesMeta } from "../verificacion/index.ts";

type NuevoAutomatico = typeof avisos.$inferInsert;

export const claveRetoNuevo = (slug: string) => `reto_nuevo:${slug}`;
export const claveRetoActualizado = (slug: string, version: number) => `reto_actualizado:${slug}:${version}`;

/**
 * Qué avisos automáticos faltan (I34), pura: dado lo publicado y las claves que ya existen.
 * - Un reto publicado sin «Reto nuevo» recibe UNO (una sola vez en la vida del reto: quitar y volver a
 *   verificar no lo repite).
 * - Un reto publicado cuyo «Reto nuevo» ya existe y que está en la versión N > 1 recibe UN «Reto
 *   actualizado» por esa versión.
 * - Un reto que no está publicado no genera nada (quitar la verificación no avisa).
 */
export function avisosFaltantes(retos: RetoMeta[], claves: ReadonlySet<string>): NuevoAutomatico[] {
  const faltan: NuevoAutomatico[] = [];
  for (const r of retos) {
    if (r.estado !== "publicado") continue;
    if (!claves.has(claveRetoNuevo(r.slug))) {
      faltan.push({
        tipo: "reto_nuevo",
        titulo: `Reto nuevo: ${r.titulo}`,
        texto: r.resumen,
        retoSlug: r.slug,
        claveAuto: claveRetoNuevo(r.slug),
      });
      continue;
    }
    if (r.version > 1 && !claves.has(claveRetoActualizado(r.slug, r.version))) {
      faltan.push({
        tipo: "reto_actualizado",
        titulo: `Reto actualizado: ${r.titulo}`,
        texto: `Este reto cambió (versión ${r.version}). Si ya lo hiciste, vale la pena volver a echarle un vistazo.`,
        retoSlug: r.slug,
        claveAuto: claveRetoActualizado(r.slug, r.version),
      });
    }
  }
  return faltan;
}

/**
 * Detecta los retos que pasaron a publicados o subieron de versión y crea sus avisos (D19, I34).
 * Es idempotente y segura en paralelo: la unicidad de `clave_auto` en la base + `ON CONFLICT DO NOTHING`
 * hacen que N llamadas simultáneas dejen exactamente un aviso por clave. Devuelve cuántos creó.
 *
 * Arranque: la PRIMERA vez (aún no existe ningún automático) los retos que ya estaban publicados se
 * registran como línea base ya archivada: no avisan a nadie, porque no son novedad (en producción hoy
 * hay retos publicados y las personas que ya hicieron su toma 1 no deben ver «Reto nuevo» de golpe).
 * La decisión de línea base se toma bajo un candado de la base para que dos primeras llamadas a la vez
 * no la mezclen con el camino normal.
 */
export async function sincronizarAvisosAutomaticos(db: Db = getDb(), retos?: RetoMeta[]): Promise<number> {
  const vigentes = retos ?? (await retosVigentesMeta(db));
  if (!vigentes.some((r) => r.estado === "publicado")) return 0;

  if ((await contarAutomaticos(db)) === 0) {
    const hecha = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('avisos:linea_base'))`);
      if ((await contarAutomaticos(tx as unknown as Db)) > 0) return false;
      const base = avisosFaltantes(vigentes, new Set()).map((a) => ({ ...a, archivadoEn: new Date() }));
      if (base.length > 0) await tx.insert(avisos).values(base).onConflictDoNothing({ target: avisos.claveAuto });
      return true;
    });
    if (hecha) return 0;
  }

  const candidatos = vigentes.filter((r) => r.estado === "publicado").flatMap((r) => [claveRetoNuevo(r.slug), claveRetoActualizado(r.slug, r.version)]);
  const existentes = await db.select({ clave: avisos.claveAuto }).from(avisos).where(inArray(avisos.claveAuto, candidatos));
  const faltan = avisosFaltantes(vigentes, new Set(existentes.map((e) => e.clave).filter((c): c is string => c !== null)));
  if (faltan.length === 0) return 0;
  const creados = await db
    .insert(avisos)
    .values(faltan)
    .onConflictDoNothing({ target: avisos.claveAuto })
    .returning({ id: avisos.id });
  return creados.length;
}

async function contarAutomaticos(db: Db): Promise<number> {
  const [f] = await db.select({ n: count() }).from(avisos).where(ne(avisos.tipo, "manual"));
  return f.n;
}
