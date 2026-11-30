import type { NextAuthOptions } from "next-auth";

/**
 * Se lee del objeto `env` en tiempo de ejecución a propósito (igual que `proveedorDePruebaActivo`):
 * `process.env.NODE_ENV` escrito literal lo reemplaza Next por "production" al compilar, y el build
 * de los e2e (que arranca con NODE_ENV=test) quedaría con cookies `__Secure-`.
 */
export function enProduccion(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV === "production";
}

/**
 * Cookies de next-auth fijadas A MANO (I25): no dependen de que `NEXTAUTH_URL` empiece con https.
 * HttpOnly + SameSite=Lax siempre; en producción además `Secure` y los prefijos `__Secure-` /
 * `__Host-`. El nombre de la cookie de sesión es el que `COOKIES_DE_SESION` ya reconoce.
 */
export function cookiesSeguras(produccion: boolean): NonNullable<NextAuthOptions["cookies"]> {
  const opciones = { httpOnly: true, sameSite: "lax" as const, path: "/", secure: produccion };
  const seguro = produccion ? "__Secure-" : "";
  const host = produccion ? "__Host-" : "";
  return {
    sessionToken: { name: `${seguro}next-auth.session-token`, options: opciones },
    callbackUrl: { name: `${seguro}next-auth.callback-url`, options: opciones },
    csrfToken: { name: `${host}next-auth.csrf-token`, options: opciones },
    pkceCodeVerifier: { name: `${seguro}next-auth.pkce.code_verifier`, options: { ...opciones, maxAge: 900 } },
    state: { name: `${seguro}next-auth.state`, options: { ...opciones, maxAge: 900 } },
    nonce: { name: `${seguro}next-auth.nonce`, options: opciones },
  };
}

/** Nombre de la cookie de sesión que lee next-auth (`authOptions.cookies.sessionToken.name`). */
export function nombreCookieSesion(): string {
  return cookiesSeguras(enProduccion()).sessionToken!.name;
}
