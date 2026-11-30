"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { crearAdapter } from "@/lib/auth/adapter";
import { COOKIES_DE_SESION } from "@/lib/auth/sesion";

/** next-auth v4 no tiene `signOut` de servidor: se borra la sesión de la base y la cookie. */
export async function salir() {
  const jar = await cookies();
  const adapter = crearAdapter();
  for (const nombre of COOKIES_DE_SESION) {
    const token = jar.get(nombre)?.value;
    if (token) await adapter.deleteSession!(token);
    jar.delete(nombre);
  }
  redirect("/ingresar");
}
