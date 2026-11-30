import { eq } from "drizzle-orm";
import { getDb } from "../../db/index.ts";
import { allowlist } from "../../db/schema.ts";
import { normalizarEmail } from "./email.ts";

export type EntradaAllowlist = typeof allowlist.$inferSelect;

export type ResultadoIngreso =
  | { ok: true; email: string; entrada: EntradaAllowlist }
  | { ok: false; motivo: "sin_email" | "email_no_verificado" | "fuera_de_allowlist" | "desactivado" };

/**
 * EL gate de ingreso (D2, I1, I22). Se llama desde el callback `signIn` de Auth.js para
 * CUALQUIER proveedor (Google hoy; email y contraseña mañana; el de pruebas).
 *  - normaliza el email (trim + minúsculas)
 *  - exige `email_verified`
 *  - exige una entrada ACTIVA en la allowlist
 */
export async function puedeIngresar(
  email: string | null | undefined,
  emailVerified: boolean | null | undefined,
): Promise<ResultadoIngreso> {
  if (!email || !email.trim()) return { ok: false, motivo: "sin_email" };
  if (emailVerified !== true) return { ok: false, motivo: "email_no_verificado" };
  const normalizado = normalizarEmail(email);
  const [entrada] = await getDb()
    .select()
    .from(allowlist)
    .where(eq(allowlist.email, normalizado))
    .limit(1);
  if (!entrada) return { ok: false, motivo: "fuera_de_allowlist" };
  if (!entrada.activo) return { ok: false, motivo: "desactivado" };
  return { ok: true, email: normalizado, entrada };
}
