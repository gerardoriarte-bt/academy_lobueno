/**
 * Texto de «Copiar para Claude» (D18): lo que el superadmin le pasa a Claude para poner al día el MDX
 * en la siguiente entrega de contenido. Puro: sin base ni DOM.
 */
export type EntradaCopia = {
  archivo: string;
  /** Versión del reto en el MDX. */
  version: number;
  items: { donde: string; texto: string; revision: { estado: "funciona" | "problema"; nota: string | null } | null }[];
  notaGeneral: string | null;
  /** AAAA-MM-DD, solo si está verificado en la plataforma. */
  verificadoEnPlataforma: string | null;
};

export function textoParaClaude(e: EntradaCopia): string {
  const lineas = [`Revisión del reto ${e.archivo} (versión ${e.version})`, ""];
  if (e.verificadoEnPlataforma) {
    lineas.push(`Verificado en la plataforma el ${e.verificadoEnPlataforma}. Pon \`verificado: ${e.verificadoEnPlataforma}\` en el MDX.`, "");
  } else {
    lineas.push("Todavía no está verificado en la plataforma.", "");
  }
  if (e.items.length === 0) {
    lineas.push("Este reto no tiene puntos en «Qué verificar».");
  } else {
    lineas.push("Puntos de «Qué verificar»:");
    for (const it of e.items) {
      const estado = it.revision ? (it.revision.estado === "funciona" ? "Funciona" : "HAY UN PROBLEMA") : "Sin revisar";
      lineas.push(`- [${estado}] ${it.donde}: ${it.texto}`);
      if (it.revision?.nota) lineas.push(`  Nota: ${it.revision.nota}`);
    }
  }
  if (e.notaGeneral) lineas.push("", `Nota general: ${e.notaGeneral}`);
  return lineas.join("\n");
}
