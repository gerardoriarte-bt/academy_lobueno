"use server";

import { revalidatePath } from "next/cache";
import { requireSuperadmin } from "@/lib/auth/dal";
import { demoPublica } from "@/lib/auth/entorno";
import { listarRetosAdmin } from "@/lib/admin/retos";
import { sincronizarAvisosAutomaticos } from "@/lib/avisos";
import { esEstadoRevision, guardarRevisionItem, quitarVerificacion, verificarReto, type ResultadoVerificacion } from "@/lib/verificacion";

export type EstadoAccion = { ok: boolean; mensaje: string } | null;

const SOLO_LECTURA = { ok: false, mensaje: "En la demo pública la verificación es de solo lectura." } as const;

const MENSAJES: Record<Exclude<ResultadoVerificacion, { ok: true }>["motivo"], string> = {
  reto_no_existe: "No encontramos ese reto. Recarga la página e inténtalo de nuevo.",
  ya_publicado_en_repo: "Este reto ya tiene fecha de verificación en el repo. Si quieres despublicarlo, se hace desde el repo.",
  ya_verificado: "Este reto ya estaba verificado.",
  no_verificado_en_plataforma: "Este reto no está verificado en la plataforma, así que no hay nada que quitar.",
};

/** Los avisos automáticos nunca deben impedir verificar un reto; la campana los vuelve a intentar sola. */
async function sincronizarSinRomper() {
  try {
    await sincronizarAvisosAutomaticos();
  } catch (e) {
    console.error("No se pudieron sincronizar los avisos automáticos", e);
  }
}

// Cada acción valida al superadmin en el servidor ANTES de tocar nada (I29): esconder el botón no basta.

/** Guarda la revisión de un punto de «Qué verificar» (I31: la clave sale del texto del punto). */
export async function guardarRevision(_prev: EstadoAccion, datos: FormData): Promise<EstadoAccion> {
  const admin = await requireSuperadmin();
  if (demoPublica()) return SOLO_LECTURA;
  const slug = String(datos.get("slug") ?? "");
  const clave = String(datos.get("clave") ?? "");
  const estado = datos.get("estado");
  if (!esEstadoRevision(estado)) return { ok: false, mensaje: "Elige «Funciona» o «Hay un problema»." };
  const fila = (await listarRetosAdmin()).find((f) => f.slug === slug);
  if (!fila || !fila.itemsVerificar.some((i) => i.clave === clave)) {
    return { ok: false, mensaje: "Ese punto ya cambió en el reto. Recarga la página para ver los puntos actuales." };
  }
  const r = await guardarRevisionItem({ adminId: admin.id, slug, clave, estado, nota: String(datos.get("nota") ?? "") });
  if (!r.ok) return { ok: false, mensaje: MENSAJES.reto_no_existe };
  revalidatePath("/admin/retos");
  return { ok: true, mensaje: "Guardado." };
}

/** «Marcar como verificado»: publica el reto al instante (I28). Una fila nueva + su evento (I29). */
export async function marcarVerificado(_prev: EstadoAccion, datos: FormData): Promise<EstadoAccion> {
  const admin = await requireSuperadmin();
  if (demoPublica()) return SOLO_LECTURA;
  // D19/I34: antes y después, para que la línea base (si es la primera vez) no se coma este «Reto nuevo».
  await sincronizarSinRomper();
  const r = await verificarReto({ adminId: admin.id, slug: String(datos.get("slug") ?? ""), nota: String(datos.get("nota") ?? "") });
  if (!r.ok) return { ok: false, mensaje: MENSAJES[r.motivo] };
  await sincronizarSinRomper();
  revalidatePath("/admin/avisos");
  revalidatePath("/admin/retos");
  return { ok: true, mensaje: "Listo: el reto ya está publicado y se ve en el catálogo." };
}

/** «Quitar verificación»: solo deshace lo verificado en la plataforma (I30). */
export async function quitarVerificado(_prev: EstadoAccion, datos: FormData): Promise<EstadoAccion> {
  const admin = await requireSuperadmin();
  if (demoPublica()) return SOLO_LECTURA;
  const r = await quitarVerificacion({ adminId: admin.id, slug: String(datos.get("slug") ?? "") });
  if (!r.ok) return { ok: false, mensaje: MENSAJES[r.motivo] };
  revalidatePath("/admin/retos");
  return { ok: true, mensaje: "Listo: el reto volvió a «Próximamente»." };
}
