import { and, eq, gt, sql } from "drizzle-orm";
import { getDb } from "../../db/index.ts";
import { allowlist, sessions, users } from "../../db/schema.ts";

export type Rol = "participante" | "superadmin";

export type UsuarioSesion = {
  id: string;
  email: string;
  nombre: string | null;
  rol: Rol;
};

/** Cookie de sesión de next-auth v4 (la variante con `__Secure-` sale cuando NEXTAUTH_URL es https). */
export const COOKIES_DE_SESION = ["next-auth.session-token", "__Secure-next-auth.session-token"] as const;

/** Saca el token de sesión de un header `Cookie`. */
export function tokenDesdeCookieHeader(header: string | null | undefined): string | null {
  if (!header) return null;
  for (const trozo of header.split(";")) {
    const i = trozo.indexOf("=");
    if (i < 0) continue;
    const nombre = trozo.slice(0, i).trim();
    if ((COOKIES_DE_SESION as readonly string[]).includes(nombre)) {
      const valor = trozo.slice(i + 1).trim();
      if (valor) return decodeURIComponent(valor);
    }
  }
  return null;
}

/**
 * Réplica de `SessionStore` de next-auth v4 (core/lib/cookie.js): junta TODAS las cookies cuyo
 * nombre EMPIEZA por `nombre` (incluye los trozos `<nombre>.N`), las ordena por el sufijo tras el
 * último `.` y concatena los valores. Es exactamente lo que next-auth trata como token de sesión.
 */
export function valorSessionStore(cookies: { name: string; value: string }[], nombre: string): string {
  const trozos: Record<string, string> = {};
  for (const { name, value } of cookies) if (name.startsWith(nombre)) trozos[name] = value;
  return Object.keys(trozos)
    .sort((a, b) => parseInt(a.split(".").pop() ?? "0") - parseInt(b.split(".").pop() ?? "0"))
    .map((k) => trozos[k])
    .join("");
}

/**
 * TODOS los tokens que alguien podría estar usando como sesión abierta (I24): el que next-auth
 * leería con su nombre configurado, el de cada variante de nombre (`__Secure-` o no), y el valor
 * suelto de cada cookie cuyo nombre empiece por una de las dos variantes. Es deliberadamente más
 * amplio que lo que lee next-auth: sobra un candidato, nunca falta.
 */
export function tokensCandidatos(cookies: { name: string; value: string }[], nombreConfigurado: string): string[] {
  const nombres = new Set<string>([nombreConfigurado, ...COOKIES_DE_SESION]);
  const tokens = new Set<string>();
  for (const nombre of nombres) {
    const junto = valorSessionStore(cookies, nombre);
    if (junto) tokens.add(junto);
  }
  for (const { name, value } of cookies) {
    if (value && [...nombres].some((n) => name.startsWith(n))) tokens.add(value.trim());
  }
  return [...tokens];
}

export type SesionActiva = {
  session: { sessionToken: string; userId: string; expires: Date };
  usuario: UsuarioSesion;
};

/**
 * Resuelve la sesión LEYENDO LA BASE EN CADA LLAMADA (D5, I22). Es la única consulta: la usan el
 * proxy, el guard, la API y el adapter de Auth.js (`getSessionAndUser` → `getServerSession`).
 * El rol y el estado salen de `allowlist`: nunca de una cookie, de un token ni de un caché.
 * Devuelve null si la sesión no existe, venció, o la persona ya no está activa en la allowlist.
 */
export async function buscarSesionActiva(token: string | null | undefined): Promise<SesionActiva | null> {
  if (!token) return null;
  const [fila] = await getDb()
    .select({
      sessionToken: sessions.sessionToken,
      expires: sessions.expires,
      id: users.id,
      email: users.email,
      nombre: users.name,
      rol: allowlist.rol,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(allowlist, eq(allowlist.email, sql`lower(btrim(${users.email}))`))
    .where(and(eq(sessions.sessionToken, token), gt(sessions.expires, sql`now()`), eq(allowlist.activo, true)))
    .limit(1);
  if (!fila) return null;
  return {
    session: { sessionToken: fila.sessionToken, userId: fila.id, expires: fila.expires },
    usuario: { id: fila.id, email: fila.email, nombre: fila.nombre, rol: fila.rol },
  };
}

export async function usuarioDesdeToken(token: string | null | undefined): Promise<UsuarioSesion | null> {
  return (await buscarSesionActiva(token))?.usuario ?? null;
}
