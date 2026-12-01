import { getServerSession } from "next-auth";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { tieneToma1 } from "../nivelacion/toma";
import { evaluarAccesoAdmin } from "./guard";
import { authOptions } from "./options";
import { tokenDeSesionActiva, type UsuarioSesion } from "./sesion";

async function tokenActual(): Promise<string | null> {
  const jar = await cookies();
  return tokenDeSesionActiva(jar.getAll().map((c) => ({ name: c.name, value: c.value })));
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

/**
 * Gate de inicio, catálogo y retos (I18): además de la sesión, exige la toma 1 de la nivelación,
 * leída de la base en cada request. Sin ella, a `/nivelacion`. NO aplica al superadmin (D7).
 * Las pantallas del participante SIEMPRE llaman a esta (un test lo exige por página).
 */
export async function requireNivelado(): Promise<UsuarioSesion> {
  const usuario = await requireUsuario();
  // D7 (2026-12-01): el superadmin ve y gestiona todo, siempre. Puede hacer la encuesta, no se le exige.
  if (usuario.rol !== "superadmin" && !(await tieneToma1(usuario.id))) redirect("/nivelacion");
  return usuario;
}

/** Gate de /admin: layout, páginas y server actions. Un participante no pasa (I2). */
export async function requireSuperadmin(): Promise<UsuarioSesion> {
  const decision = await evaluarAccesoAdmin(await tokenActual());
  if (decision.tipo === "sin_sesion") redirect("/ingresar");
  if (decision.tipo === "prohibido") redirect("/sin-permiso");
  return decision.usuario;
}
