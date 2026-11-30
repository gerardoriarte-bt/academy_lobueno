import type { AdapterUser } from "next-auth/adapters";
import { randomUUID } from "node:crypto";
import { crearAdapter } from "./adapter.ts";
import { puedeIngresar, type ResultadoIngreso } from "./allowlist.ts";

const VIDA_SESION_MS = 30 * 24 * 60 * 60 * 1000;

export type ResultadoLoginPrueba =
  | { ok: true; sessionToken: string; expires: Date; userId: string }
  | Extract<ResultadoIngreso, { ok: false }>;

/**
 * Proveedor de pruebas: mismo gate que Google (`puedeIngresar`), misma tabla de sesiones y
 * mismo evento `login`. Auth.js no admite credenciales con sesiones en base de datos, por eso
 * la sesión se crea aquí con el mismo adapter.
 */
export async function iniciarSesionDePrueba(entrada: {
  email: string;
  emailVerificado?: boolean;
  nombre?: string;
}): Promise<ResultadoLoginPrueba> {
  const gate = await puedeIngresar(entrada.email, entrada.emailVerificado ?? true);
  if (!gate.ok) return gate;

  const adapter = crearAdapter();
  let usuario = await adapter.getUserByEmail!(gate.email);
  if (!usuario) {
    try {
      usuario = (await adapter.createUser!({
        email: gate.email,
        name: entrada.nombre ?? gate.email.split("@")[0],
        emailVerified: new Date(),
      })) as AdapterUser;
    } catch (error) {
      // Dos primeros ingresos simultáneos de la misma persona: gana uno, el otro reutiliza su fila.
      usuario = await adapter.getUserByEmail!(gate.email);
      if (!usuario) throw error;
    }
  }
  const sessionToken = randomUUID();
  const expires = new Date(Date.now() + VIDA_SESION_MS);
  await adapter.createSession!({ sessionToken, userId: usuario.id, expires });
  return { ok: true, sessionToken, expires, userId: usuario.id };
}
