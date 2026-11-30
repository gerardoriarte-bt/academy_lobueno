import type { Adapter, AdapterAccount, AdapterUser } from "next-auth/adapters";
import { createHash, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb } from "../../db/index.ts";
import { accounts, allowlist, sessions, users } from "../../db/schema.ts";
import { registrarEvento } from "../events/index.ts";
import { normalizarEmail } from "./email.ts";
import { buscarSesionActiva } from "./sesion.ts";

/** Clave de idempotencia del `login`: una por sesión creada. Se guarda el hash, no el token. */
export function claveLogin(sessionToken: string): string {
  return `login:${createHash("sha256").update(sessionToken).digest("hex")}`;
}

type FilaUsuario = typeof users.$inferSelect;

const aUsuario = (f: FilaUsuario): AdapterUser => ({
  id: f.id,
  email: f.email,
  emailVerified: f.emailVerified,
  name: f.name,
  image: f.image,
});

function errorDeEnlace(mensaje: string): Error {
  const e = new Error(mensaje);
  e.name = "AccountNotLinkedError";
  return e;
}

/** Email del payload de un `id_token` (JWT) recibido directo del proveedor; null si no hay o no se lee. */
function emailDeIdToken(idToken: string | null | undefined): string | null {
  if (!idToken) return null;
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString("utf8")) as { email?: unknown };
    return typeof payload.email === "string" && payload.email ? payload.email : null;
  } catch {
    return null;
  }
}

/**
 * Adapter propio de next-auth v4 sobre Drizzle, solo con lo que usan las sesiones en base de
 * datos y OAuth. Ajustes de la academia:
 *  - el email se guarda normalizado
 *  - `createUser` se niega si el email no está en la allowlist (segunda barrera de I1)
 *  - `getSessionAndUser` lee el rol/estado de la allowlist en cada request (I22)
 *  - `createSession` emite el evento `login` (idempotente por sesión)
 * La conexión se abre al usar un método, no al importar (el build no tiene DATABASE_URL).
 */
export function crearAdapter(): Adapter {
  return {
    async createUser(datos: Omit<AdapterUser, "id">) {
      const db = getDb();
      const email = normalizarEmail(datos.email);
      const [entrada] = await db.select().from(allowlist).where(eq(allowlist.email, email)).limit(1);
      if (!entrada || !entrada.activo) {
        throw new Error("Email fuera de la allowlist: no se crea el usuario.");
      }
      const [fila] = await db
        .insert(users)
        .values({
          id: randomUUID(),
          name: datos.name ?? null,
          email,
          emailVerified: datos.emailVerified ?? null,
          image: datos.image ?? null,
          rol: entrada.rol,
        })
        .returning();
      return aUsuario(fila);
    },

    async getUser(id) {
      const [fila] = await getDb().select().from(users).where(eq(users.id, id)).limit(1);
      return fila ? aUsuario(fila) : null;
    },

    async getUserByEmail(email) {
      const [fila] = await getDb().select().from(users).where(eq(users.email, normalizarEmail(email))).limit(1);
      return fila ? aUsuario(fila) : null;
    },

    async getUserByAccount({ provider, providerAccountId }) {
      const [fila] = await getDb()
        .select({ usuario: users })
        .from(accounts)
        .innerJoin(users, eq(users.id, accounts.userId))
        .where(and(eq(accounts.provider, provider), eq(accounts.providerAccountId, providerAccountId)))
        .limit(1);
      return fila ? aUsuario(fila.usuario) : null;
    },

    async updateUser(datos) {
      const cambios: Partial<typeof users.$inferInsert> = {};
      if (datos.name !== undefined) cambios.name = datos.name;
      if (datos.image !== undefined) cambios.image = datos.image;
      if (datos.emailVerified !== undefined) cambios.emailVerified = datos.emailVerified;
      const db = getDb();
      const [fila] = Object.keys(cambios).length
        ? await db.update(users).set(cambios).where(eq(users.id, datos.id)).returning()
        : await db.select().from(users).where(eq(users.id, datos.id)).limit(1);
      return aUsuario(fila);
    },

    async linkAccount(cuenta: AdapterAccount) {
      const db = getDb();
      // I24, defensa estructural: un usuario tiene como máximo UNA cuenta por proveedor. Si ya
      // tiene una, no se enlaza otra, venga la cookie que venga (next-auth enlaza al usuario de la
      // sesión abierta sin mirar el email del perfil). El nombre `AccountNotLinkedError` hace que
      // next-auth redirija a `/ingresar?error=OAuthAccountNotLinked` en vez de un error genérico.
      const [previa] = await db
        .select({ id: accounts.providerAccountId })
        .from(accounts)
        .where(and(eq(accounts.userId, cuenta.userId), eq(accounts.provider, cuenta.provider)))
        .limit(1);
      if (previa && previa.id !== cuenta.providerAccountId) {
        throw errorDeEnlace("El usuario ya tiene una cuenta de este proveedor.");
      }
      // Hueco que cierra la capa 1 para quien AÚN NO tiene cuenta (p. ej. creado por el login de
      // prueba) y llega con sesión ajena: si el token del proveedor trae el email (Google siempre
      // trae `id_token`), debe coincidir con el del usuario destino.
      const emailToken = emailDeIdToken(cuenta.id_token);
      if (emailToken) {
        const [destino] = await db.select({ email: users.email }).from(users).where(eq(users.id, cuenta.userId)).limit(1);
        if (!destino || normalizarEmail(destino.email) !== normalizarEmail(emailToken)) {
          throw errorDeEnlace("El email de la cuenta no coincide con el del usuario.");
        }
      }
      await db
        .insert(accounts)
        .values({
          userId: cuenta.userId,
          type: cuenta.type,
          provider: cuenta.provider,
          providerAccountId: cuenta.providerAccountId,
          refresh_token: cuenta.refresh_token ?? null,
          access_token: cuenta.access_token ?? null,
          expires_at: cuenta.expires_at ?? null,
          token_type: cuenta.token_type ?? null,
          scope: cuenta.scope ?? null,
          id_token: cuenta.id_token ?? null,
          session_state: typeof cuenta.session_state === "string" ? cuenta.session_state : null,
        })
        .onConflictDoNothing({ target: [accounts.provider, accounts.providerAccountId] });
    },

    async createSession({ sessionToken, userId, expires }) {
      const [fila] = await getDb().insert(sessions).values({ sessionToken, userId, expires }).returning();
      await registrarEvento({ tipo: "login", userId, idempotencyKey: claveLogin(sessionToken) });
      return fila;
    },

    async getSessionAndUser(sessionToken) {
      const activa = await buscarSesionActiva(sessionToken);
      if (!activa) return null;
      const { usuario, session } = activa;
      // `rol` viene de la allowlist (I22); el session callback lo copia a la sesión.
      return {
        session,
        user: { id: usuario.id, email: usuario.email, name: usuario.nombre, emailVerified: null, rol: usuario.rol } as AdapterUser,
      };
    },

    async updateSession({ sessionToken, expires }) {
      if (!expires) return null;
      const [fila] = await getDb()
        .update(sessions)
        .set({ expires })
        .where(eq(sessions.sessionToken, sessionToken))
        .returning();
      return fila ?? null;
    },

    async deleteSession(sessionToken) {
      await getDb().delete(sessions).where(eq(sessions.sessionToken, sessionToken));
    },
  };
}
