import { cookies } from "next/headers";
import { puedeIngresar } from "./allowlist.ts";
import { normalizarEmail } from "./email.ts";
import { nombreCookieSesion } from "./cookies.ts";
import { buscarSesionActiva, tokensCandidatos } from "./sesion.ts";

type ArgsSignIn = {
  user?: { email?: string | null };
  profile?: { email?: string | null; email_verified?: boolean | null } | null;
};

/**
 * Cookies de la petición en curso. Sin try/catch a propósito: si no se pueden leer, el login falla
 * (fail-closed).
 */
async function cookiesDeLaPeticion(): Promise<{ name: string; value: string }[]> {
  const jar = await cookies();
  return jar.getAll().map((c) => ({ name: c.name, value: c.value }));
}

/**
 * Callback `signIn` de Auth.js: pasa por el MISMO gate para cualquier proveedor (I1, D2).
 * Si devuelve algo distinto de `true`, Auth.js no crea el usuario ni la sesión.
 *
 * I24: el gate usa SIEMPRE el email del perfil del proveedor (`profile.email`), nunca `user.email`:
 * para una persona que ya existe, `user` es la fila guardada. Además, next-auth v4 enlaza una cuenta
 * nueva al usuario de la sesión abierta (`linkAccount({...account, userId: sesión})` en
 * core/lib/callback-handler.js) sin comparar emails, y `linkAccount` del adapter no recibe el
 * perfil. Por eso la comprobación vive AQUÍ, que sí lo recibe: si hay una sesión abierta y su email
 * no es el del perfil, se rechaza y la cuenta nunca llega a enlazarse.
 */
export async function signInCallback({ profile }: ArgsSignIn): Promise<true | string> {
  const email = profile?.email;
  const resultado = await puedeIngresar(email, profile?.email_verified === true);
  if (!resultado.ok) return "/pide-acceso";

  // Capa 2 de I24: se revisan TODOS los candidatos a "sesión abierta" (lo que lee next-auth con su
  // nombre configurado, trozos `.N` incluidos, y cualquier cookie con prefijo de sesión). Si alguno
  // resuelve a una sesión activa de OTRO email, se rechaza. La capa 1 (unique + `linkAccount`) no
  // depende de las cookies.
  for (const token of tokensCandidatos(await cookiesDeLaPeticion(), nombreCookieSesion())) {
    const sesion = await buscarSesionActiva(token);
    if (sesion && normalizarEmail(sesion.usuario.email) !== resultado.email) {
      return "/ingresar?error=SesionAbierta";
    }
  }
  return true;
}
