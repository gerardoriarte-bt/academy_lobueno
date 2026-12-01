"use server";

import { revalidatePath } from "next/cache";
import { requireSuperadmin } from "@/lib/auth/dal";
import { desbloquearManualmente } from "@/lib/unlock";

export type EstadoDesbloqueo = { ok: boolean; mensaje: string } | null;

const MENSAJES = {
  persona_no_existe: "No encontramos a esa persona. Recarga la página e inténtalo de nuevo.",
  reto_no_existe: "No encontramos ese reto. Recarga la página e inténtalo de nuevo.",
  reto_no_disponible: "Ese reto todavía es un borrador y no se puede abrir.",
} as const;

/** Desbloqueo manual (I7). Valida al superadmin en el servidor ANTES de tocar nada (I2). */
export async function desbloquearReto(_prev: EstadoDesbloqueo, datos: FormData): Promise<EstadoDesbloqueo> {
  const admin = await requireSuperadmin();
  const userId = String(datos.get("userId") ?? "");
  const retoSlug = String(datos.get("retoSlug") ?? "");
  if (!userId || !retoSlug) return { ok: false, mensaje: "Elige el reto que quieres abrir." };
  const r = await desbloquearManualmente({ adminId: admin.id, userId, retoSlug });
  if (!r.ok) return { ok: false, mensaje: MENSAJES[r.motivo] };
  revalidatePath("/admin/personas");
  return { ok: true, mensaje: r.yaEstaba ? "Ese reto ya estaba desbloqueado." : "Reto desbloqueado. Queda registrado." };
}
