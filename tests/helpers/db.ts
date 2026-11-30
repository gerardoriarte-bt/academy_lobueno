import { sql } from "drizzle-orm";
import { cerrarDb, getDb } from "../../db/index.ts";
import { allowlist } from "../../db/schema.ts";
import { iniciarSesionDePrueba } from "../../lib/auth/login-prueba.ts";
import type { Rol } from "../../lib/auth/sesion.ts";

export async function limpiarBase() {
  await getDb().execute(
    sql`truncate table events, sessions, accounts, verification_tokens, allowlist, users restart identity cascade`,
  );
}

export async function crearEntrada(email: string, rol: Rol = "participante", activo = true) {
  const [fila] = await getDb().insert(allowlist).values({ email, rol, activo }).returning();
  return fila;
}

/** Crea la entrada de la allowlist y una sesión real (mismo camino que el login de prueba). */
export async function personaConSesion(email: string, rol: Rol = "participante") {
  await crearEntrada(email, rol);
  const r = await iniciarSesionDePrueba({ email });
  if (!r.ok) throw new Error(`No se pudo iniciar sesión de ${email}: ${r.motivo}`);
  return { token: r.sessionToken, userId: r.userId, cookie: `next-auth.session-token=${r.sessionToken}` };
}

export { cerrarDb };
