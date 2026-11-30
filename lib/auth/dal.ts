import { getServerSession } from "next-auth";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { evaluarAccesoAdmin } from "./guard";
import { authOptions } from "./options";
import { COOKIES_DE_SESION, type UsuarioSesion } from "./sesion";

async function tokenActual(): Promise<string | null> {
  const jar = await cookies();
  for (const nombre of COOKIES_DE_SESION) {
    const valor = jar.get(nombre)?.value;
    if (valor) return valor;
  }
  return null;
}

/**
 * Usuario de la request actual vía `getServerSession`; el adapter lee la base y la allowlist en
 * cada llamada (nada de caché: I22).
 */
export async function getUsuario(): Promise<UsuarioSesion | null> {
  // next-auth genera un token CSRF aleatorio en cada llamada: tiene que ser en tiempo de request.
  await connection();
  const sesion = await getServerSession(authOptions);
  if (!sesion?.user?.id) return null;
  return {
    id: sesion.user.id,
    email: sesion.user.email ?? "",
    nombre: sesion.user.name ?? null,
    rol: sesion.user.rol,
  };
}

/** Gate de las pantallas del participante. */
export async function requireUsuario(): Promise<UsuarioSesion> {
  const usuario = await getUsuario();
  if (!usuario) redirect("/ingresar");
  return usuario;
}

/** Gate de /admin: layout, páginas y server actions. Un participante no pasa (I2). */
export async function requireSuperadmin(): Promise<UsuarioSesion> {
  const decision = await evaluarAccesoAdmin(await tokenActual());
  if (decision.tipo === "sin_sesion") redirect("/ingresar");
  if (decision.tipo === "prohibido") redirect("/sin-permiso");
  return decision.usuario;
}
