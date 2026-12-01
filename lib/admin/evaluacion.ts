import { and, eq, ne, sql } from "drizzle-orm";
import { getDb, type Db } from "../../db/index.ts";
import { allowlist, nivelacionTomas, users } from "../../db/schema.ts";
import { CUESTIONARIO_VERSION, type Respuestas } from "../nivelacion/cuestionario.ts";
import { construirReporte, type Reporte, type TomaReporte } from "../nivelacion/reporte.ts";

/**
 * Datos del reporte de la empresa. Solo para el superadmin (quien llama ya lo validó).
 * - La toma 1 de cada participante ACTIVO de la allowlist; el superadmin queda fuera de los agregados (D7).
 * - Solo tomas del cuestionario vigente: las de otra versión no se pueden interpretar con estas reglas.
 * - Todo se recalcula desde las respuestas crudas (I18); no hay contadores guardados.
 */
export async function cargarReporteEvaluacion(db: Db = getDb()): Promise<Reporte> {
  const filas = await db
    .select({
      nombre: users.name,
      email: users.email,
      respuestas: nivelacionTomas.respuestas,
    })
    .from(nivelacionTomas)
    .innerJoin(users, eq(users.id, nivelacionTomas.userId))
    .innerJoin(allowlist, eq(allowlist.email, sql`lower(btrim(${users.email}))`))
    .where(
      and(
        eq(nivelacionTomas.toma, 1),
        eq(nivelacionTomas.cuestionarioVersion, CUESTIONARIO_VERSION),
        eq(allowlist.activo, true),
        ne(allowlist.rol, "superadmin"),
      ),
    );
  const tomas: TomaReporte[] = filas.map((f) => ({
    nombre: f.nombre || f.email,
    email: f.email,
    respuestas: f.respuestas as Partial<Respuestas>,
  }));
  return construirReporte(tomas);
}
