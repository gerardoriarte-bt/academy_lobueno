import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "../../db/index.ts";
import { allowlist, users } from "../../db/schema.ts";
import { normalizarEmail } from "./email.ts";
import type { Rol } from "./sesion.ts";

export type FilaAllowlist = typeof allowlist.$inferSelect;

export type ResultadoAdmin =
  | { ok: true }
  | { ok: false; motivo: "email_invalido" | "ya_existe" | "no_existe" | "ultimo_superadmin" };

// Un solo candado para toda operación que pueda dejar a la plataforma sin superadmin (I23).
const CANDADO_SUPERADMIN = 727001;
const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function listarAllowlist(): Promise<FilaAllowlist[]> {
  return getDb().select().from(allowlist).orderBy(asc(allowlist.email));
}

export async function invitarEmail(entrada: {
  email: string;
  rol: Rol;
  invitadoPor: string | null;
}): Promise<ResultadoAdmin> {
  const email = normalizarEmail(entrada.email);
  if (!EMAIL_VALIDO.test(email)) return { ok: false, motivo: "email_invalido" };
  const insertadas = await getDb()
    .insert(allowlist)
    .values({ email, rol: entrada.rol, activo: true, invitadoPor: entrada.invitadoPor })
    .onConflictDoNothing({ target: allowlist.email })
    .returning({ id: allowlist.id });
  return insertadas.length === 1 ? { ok: true } : { ok: false, motivo: "ya_existe" };
}

/**
 * Cambia el rol y/o el estado de una entrada. Rechaza lo que dejaría 0 superadmins activos (I23).
 * Todo ocurre en una transacción con candado: dos degradaciones en paralelo se serializan y la
 * segunda ve el estado ya cambiado por la primera.
 */
export async function modificarEntrada(
  id: string,
  cambios: { rol?: Rol; activo?: boolean },
): Promise<ResultadoAdmin> {
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${CANDADO_SUPERADMIN})`);
    const [entrada] = await tx.select().from(allowlist).where(eq(allowlist.id, id)).limit(1);
    if (!entrada) return { ok: false, motivo: "no_existe" } as const;

    const rolNuevo = cambios.rol ?? entrada.rol;
    const activoNuevo = cambios.activo ?? entrada.activo;
    const eraSuperadminActivo = entrada.rol === "superadmin" && entrada.activo;
    const seguiraSiendo = rolNuevo === "superadmin" && activoNuevo;

    if (eraSuperadminActivo && !seguiraSiendo) {
      const [{ n }] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(allowlist)
        .where(and(eq(allowlist.rol, "superadmin"), eq(allowlist.activo, true)));
      if (n <= 1) return { ok: false, motivo: "ultimo_superadmin" } as const;
    }

    await tx
      .update(allowlist)
      .set({ rol: rolNuevo, activo: activoNuevo, actualizadoEn: new Date() })
      .where(eq(allowlist.id, id));
    // Reflejo del rol en `users` (la fuente de verdad en cada request es `allowlist`).
    await tx.update(users).set({ rol: rolNuevo }).where(eq(users.email, entrada.email));
    return { ok: true } as const;
  });
}
