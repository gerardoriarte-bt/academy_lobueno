import { sql } from "drizzle-orm";
import { cerrarDb, getDb } from "../../db/index.ts";
import { allowlist, nivelacionTomas } from "../../db/schema.ts";
import { iniciarSesionDePrueba } from "../../lib/auth/login-prueba.ts";
import type { Rol } from "../../lib/auth/sesion.ts";
import type { RetoRef } from "../../lib/unlock/tipos.ts";

export async function limpiarBase() {
  await getDb().execute(
    sql`truncate table nivelacion_tomas, caminos_elegidos, aperturas_retos, progreso_pasos, entregas, desbloqueos_manuales, me_trabe, events, sessions, accounts, verification_tokens, allowlist, users restart identity cascade`,
  );
}

export async function crearEntrada(email: string, rol: Rol = "participante", activo = true) {
  const [fila] = await getDb().insert(allowlist).values({ email, rol, activo }).returning();
  return fila;
}

/** Respuestas fijas de una persona de prueba (nivel 1, área Marketing). Cero datos personales. */
export const RESPUESTAS_BASE = {
  P1: "marketing",
  P2: "nunca",
  P3: [] as string[],
  P4: "tal-cual",
  P5: "no",
  P6: "no-se-que-es",
  P7: "envio",
  P8: "3",
  P9: "no-se-empezar",
};

/**
 * Siembra la toma 1 DIRECTO en la base (sin pasar por el código de S5 ni emitir eventos), para que
 * los tests de S1–S4 pasen el gate de la nivelación sin debilitarlo (I18).
 */
export async function sembrarToma1(userId: string, respuestas: Record<string, string | string[]> = RESPUESTAS_BASE) {
  await getDb()
    .insert(nivelacionTomas)
    .values({
      userId,
      toma: 1,
      respuestas,
      cuestionarioVersion: "1",
      scoringVersion: "1",
      nivel: 1,
      uso: 0,
      criterio: 0,
      area: typeof respuestas.P1 === "string" && respuestas.P1 !== "otra" ? respuestas.P1 : null,
    })
    .onConflictDoNothing();
}

/**
 * Crea la entrada de la allowlist y una sesión real (mismo camino que el login de prueba).
 * Por defecto ya hizo la nivelación (toma 1 sembrada); `{ nivelar: false }` para probar el gate.
 */
export async function personaConSesion(
  email: string,
  rol: Rol = "participante",
  opciones: { nivelar?: boolean; respuestas?: Record<string, string | string[]> } = {},
) {
  await crearEntrada(email, rol);
  const r = await iniciarSesionDePrueba({ email });
  if (!r.ok) throw new Error(`No se pudo iniciar sesión de ${email}: ${r.motivo}`);
  if (opciones.nivelar !== false) await sembrarToma1(r.userId, opciones.respuestas);
  return { token: r.sessionToken, userId: r.userId, cookie: `next-auth.session-token=${r.sessionToken}` };
}

export { cerrarDb };

/** Reto sintético para probar progreso y desbloqueo sin depender del contenido real. */
export function retoDePrueba(
  id: string,
  orden: number,
  pasos: (string | { id: string; camino?: string })[] = ["a", "b", "c"],
  extra: Partial<RetoRef> & { entrega?: { tipo: "texto" | "link" | "imagen"; instruccion?: string } } = {},
) {
  const { entrega, ...resto } = extra;
  return {
    id,
    slug: id,
    orden,
    recorrido: "tronco-comun" as const,
    estado: "publicado" as const,
    version: 1,
    pasos: pasos.map((p) => (typeof p === "string" ? { id: p } : p)),
    entrega: { tipo: entrega?.tipo ?? ("texto" as const) },
    ...resto,
  };
}

export const uuid = () => crypto.randomUUID();
