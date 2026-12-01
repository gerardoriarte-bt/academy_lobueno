"use server";

import { revalidatePath } from "next/cache";
import { requireSuperadmin } from "@/lib/auth/dal";
import { MAX_COMENTARIO, revisarEntrega } from "@/lib/entregas/revision";

export type EstadoRevision = { ok: boolean; mensaje: string; entregaId: string } | null;

const MENSAJES = {
  entrega_no_existe: "No encontramos esa entrega. Recarga la página e inténtalo de nuevo.",
  ya_revisada: "Esa entrega ya estaba revisada (quizá desde otra pestaña). Recarga la página para ver la decisión.",
  comentario_requerido: "Escribe qué debe ajustar la persona.",
  comentario_muy_largo: `El comentario es demasiado largo (máximo ${MAX_COMENTARIO} caracteres).`,
  resultado_invalido: "Elige si apruebas la entrega o pides un ajuste.",
} as const;

/** Aprobar o pedir ajuste (I20). Valida al superadmin en el servidor ANTES de tocar nada (I2). */
export async function revisarEntregaAccion(_prev: EstadoRevision, datos: FormData): Promise<EstadoRevision> {
  const admin = await requireSuperadmin();
  const entregaId = String(datos.get("entregaId") ?? "");
  const resultado = String(datos.get("resultado") ?? "");
  const comentario = String(datos.get("comentario") ?? "");
  if (resultado !== "aprobada" && resultado !== "ajuste_pedido") {
    return { ok: false, mensaje: MENSAJES.resultado_invalido, entregaId };
  }
  const r = await revisarEntrega({ adminId: admin.id, entregaId, resultado, comentario });
  if (!r.ok) return { ok: false, mensaje: MENSAJES[r.motivo], entregaId };
  revalidatePath("/admin/entregas");
  return {
    ok: true,
    mensaje: resultado === "aprobada" ? "Entrega aprobada." : "Ajuste pedido. La persona verá tu comentario.",
    entregaId,
  };
}
