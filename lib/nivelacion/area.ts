import { getDb, type Db } from "../../db/index.ts";
import { retosDelCatalogo } from "../unlock/index.ts";
import type { RetoMeta } from "../content/tipos.ts";
import type { Area } from "../content/taxonomia.ts";
import { areaDe } from "./toma.ts";

/**
 * D8: quien respondió «Otra» en P1 no tiene rama y ve solo retos `areas: [todas]`. Quien eligió un
 * área concreta ve el catálogo como hasta ahora (los filtros del catálogo hacen el resto).
 */
export function retosParaArea<R extends { areas?: readonly string[] }>(retos: R[], area: Area | null): R[] {
  if (area !== null) return retos;
  return retos.filter((r) => r.areas?.includes("todas"));
}

/** Retos que esta persona puede ver, según el área de su toma más reciente. Servidor + base. */
export async function retosVisiblesPara(userId: string, db: Db = getDb()): Promise<RetoMeta[]> {
  return retosParaArea(retosDelCatalogo(), await areaDe(userId, db));
}
