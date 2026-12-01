import { and, eq, gt, sql } from "drizzle-orm";
import { getDb } from "../../db/index.ts";
import { allowlist, sessions, users } from "../../db/schema.ts";
import { nombreCookieSesion } from "./cookies.ts";

export type Rol = "participante" | "superadmin";

export type UsuarioSesion = {
  id: string;
  email: string;
  nombre: string | null;
  rol: Rol;
};

/** Cookie de sesión de next-auth v4 (la variante con `__Secure-` sale cuando NEXTAUTH_URL es https). */
export const COOKIES_DE_SESION = ["next-auth.session-token", "__Secure-next-auth.session-token"] as const;

/** Cookies de un header `Cookie` (valores decodificados; un valor mal codificado queda tal cual). */
export function cookiesDesdeHeader(header: string | null | undefined): { name: string; value: string }[] {
  if (!header) return [];
  const lista: { name: string; value: string }[] = [];
  for (const trozo of header.split(";")) {
    const i = trozo.indexOf("=");
    if (i < 0) continue;
    const name = trozo.slice(0, i).trim();
    const crudo = trozo.slice(i + 1).trim();
    let value = crudo;
    try {
      value = decodeURIComponent(crudo);
    } catch {
      /* se deja el valor crudo */
    }
    if (name) lista.push({ name, value });
  }
  return lista;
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

/**
 * Token de la sesión ACTIVA entre todos los candidatos (`tokensCandidatos`: misma semántica que el
 * callback `signIn`, I24): el primero que resuelve a una sesión vigente, o null. Lo usan el proxy,
 * el guard, la API admin y el DAL en lugar de tomar "la primera cookie con nombre de sesión", que
 * una cookie basura antepuesta o un token troceado en `.N` dejaban sin sesión (o con otra).
 */
export async function tokenDeSesionActiva(cookies: { name: string; value: string }[]): Promise<string | null> {
  for (const token of tokensCandidatos(cookies, nombreCookieSesion())) {
    if (await buscarSesionActiva(token)) return token;
  }
  return null;
}
