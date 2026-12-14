"use server";

import { revalidatePath } from "next/cache";
import { requireSuperadmin } from "@/lib/auth/dal";
import { demoPublica } from "@/lib/auth/entorno";
import { archivarAviso, crearAviso } from "@/lib/avisos";

export type EstadoAviso = { ok: boolean; mensaje: string } | null;

const SOLO_LECTURA = { ok: false, mensaje: "En la demo pública los avisos son de solo lectura." } as const;

// Cada acción valida al superadmin en el servidor ANTES de tocar nada (I33): esconder el botón no basta.

/** Crea un aviso para todos o para un área (D19). */
export async function crearAvisoAccion(_prev: EstadoAviso, datos: FormData): Promise<EstadoAviso> {
  const admin = await requireSuperadmin();
  if (demoPublica()) return SOLO_LECTURA;
  const r = await crearAviso({
    adminId: admin.id,
    titulo: datos.get("titulo"),
    texto: datos.get("texto"),
    retoSlug: datos.get("reto"),
    destino: datos.get("destino"),
  });
  if (!r.ok) return { ok: false, mensaje: r.errores.join(" ") };
  revalidatePath("/admin/avisos");
  return { ok: true, mensaje: "Listo: el aviso ya le aparece a quien corresponde." };
}

/** Archiva un aviso: deja de verse en la campana de todas las personas. */
export async function archivarAvisoAccion(datos: FormData): Promise<void> {
  const admin = await requireSuperadmin();
  if (demoPublica()) return;
  await archivarAviso({ adminId: admin.id, avisoId: String(datos.get("avisoId") ?? "") });
  revalidatePath("/admin/avisos");
}
