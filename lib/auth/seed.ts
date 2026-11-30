import { and, eq, sql } from "drizzle-orm";
import { getDb } from "../../db/index.ts";
import { allowlist } from "../../db/schema.ts";
import { normalizarEmail } from "./email.ts";

/**
 * Seed idempotente del primer superadmin (I23). Correrlo dos veces deja lo mismo.
 * Si ya hay un superadmin activo, solo se asegura de que SUPERADMIN_EMAIL esté en la lista.
 */
export async function sembrarSuperadmin(emailCrudo: string | undefined): Promise<{ email: string }> {
  if (!emailCrudo || !emailCrudo.trim()) throw new Error("Falta SUPERADMIN_EMAIL.");
  const email = normalizarEmail(emailCrudo);
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(727001)`);
    await tx.insert(allowlist).values({ email, rol: "superadmin", activo: true }).onConflictDoNothing();
    const [activo] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(allowlist)
      .where(and(eq(allowlist.rol, "superadmin"), eq(allowlist.activo, true)));
    if ((activo?.n ?? 0) === 0) {
      await tx
        .update(allowlist)
        .set({ rol: "superadmin", activo: true, actualizadoEn: new Date() })
        .where(eq(allowlist.email, email));
    }
  });
  return { email };
}
