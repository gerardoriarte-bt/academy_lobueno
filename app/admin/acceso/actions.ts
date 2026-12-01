"use server";

import { revalidatePath } from "next/cache";
import { requireSuperadmin } from "@/lib/auth/dal";
import { demoPublica } from "@/lib/auth/entorno";
import { invitarEmail, modificarEntrada, type ResultadoAdmin } from "@/lib/auth/allowlist-admin";
import type { Rol } from "@/lib/auth/sesion";

export type EstadoAccion = { ok: boolean; mensaje: string } | null;

const MENSAJES: Record<Exclude<ResultadoAdmin, { ok: true }>["motivo"], string> = {
  email_invalido: "Ese email no parece válido. Revisa que tenga el formato nombre@empresa.com.",
  ya_existe: "Ese email ya está en la lista. Búscalo abajo para cambiar su rol o reactivarlo.",
  no_existe: "No encontramos esa persona. Recarga la página e inténtalo de nuevo.",
  ultimo_superadmin:
    "No se puede: debe quedar al menos un superadmin activo. Haz superadmin a otra persona primero.",
};

function traducir(r: ResultadoAdmin, exito: string): EstadoAccion {
  return r.ok ? { ok: true, mensaje: exito } : { ok: false, mensaje: MENSAJES[r.motivo] };
}

const esRol = (v: unknown): v is Rol => v === "participante" || v === "superadmin";

// Cada acción valida al superadmin en el servidor ANTES de tocar nada (I2).

export async function invitar(_prev: EstadoAccion, datos: FormData): Promise<EstadoAccion> {
  const admin = await requireSuperadmin();
  if (demoPublica()) return { ok: false, mensaje: "En la demo pública el acceso es de solo lectura." };
  const rol = datos.get("rol");
  const r = await invitarEmail({
    email: String(datos.get("email") ?? ""),
    rol: esRol(rol) ? rol : "participante",
    invitadoPor: admin.id,
  });
  revalidatePath("/admin/acceso");
  return traducir(r, "Listo: ya puede ingresar con ese email.");
}

export async function cambiarRol(_prev: EstadoAccion, datos: FormData): Promise<EstadoAccion> {
  await requireSuperadmin();
  if (demoPublica()) return { ok: false, mensaje: "En la demo pública el acceso es de solo lectura." };
  const rol = datos.get("rol");
  if (!esRol(rol)) return { ok: false, mensaje: "Rol no válido." };
  const r = await modificarEntrada(String(datos.get("id") ?? ""), { rol });
  revalidatePath("/admin/acceso");
  return traducir(r, "Rol actualizado. Se aplica desde su siguiente pantalla.");
}

export async function cambiarActivo(_prev: EstadoAccion, datos: FormData): Promise<EstadoAccion> {
  await requireSuperadmin();
  if (demoPublica()) return { ok: false, mensaje: "En la demo pública el acceso es de solo lectura." };
  const activo = datos.get("activo") === "1";
  const r = await modificarEntrada(String(datos.get("id") ?? ""), { activo });
  revalidatePath("/admin/acceso");
  return traducir(r, activo ? "Acceso reactivado." : "Acceso desactivado. Ya no puede entrar.");
}
