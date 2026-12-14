"use server";

import { getUsuario } from "@/lib/auth/dal";
import { marcarAvisosLeidos } from "@/lib/avisos";

/** Al abrir la campana: marca como leídos los avisos de ESTA persona (I32). Sin sesión no hace nada. */
export async function marcarLeidosAccion(): Promise<void> {
  const usuario = await getUsuario();
  if (!usuario) return;
  await marcarAvisosLeidos({ id: usuario.id, rol: usuario.rol });
}
