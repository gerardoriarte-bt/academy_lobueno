import type { RetoMeta } from "@/lib/content/tipos";
import type { EstadoReto, Participante } from "./tipos";

/**
 * MOCK (V0): persona de ejemplo con progreso parcial. No es una persona real.
 * Los ids de paso son los reales de content/retos/*.mdx (I6: el progreso se ancla a ids).
 */
export const PARTICIPANTE_EJEMPLO: Participante = {
  nombre: "Camila",
  area: "Marketing",
  retosCompletados: ["prompts-que-sirven"],
  retoActual: "tu-primer-bot",
  pasosHechos: {
    "prompts-que-sirven": [
      "abrir-gemini",
      "elegir-tarea",
      "pedido-vago",
      "anotar-que-falta",
      "nuevo-chat",
      "escribir-rol",
      "agregar-contexto",
      "pedir-tarea",
      "pedir-formato",
      "enviar-prompt",
      "comparar",
      "verificar-datos",
      "ajustar",
      "copiar-prompt",
    ],
    "tu-primer-bot": ["duplicar-plantilla", "abrir-chat"],
  },
};

export const CONTACTO_GER = {
  nombre: "Ger",
  correo: "ger@example.com",
};

/** Reto previo del mismo recorrido (el que hay que terminar para abrir este). */
export function retoQueFalta(reto: RetoMeta, retos: RetoMeta[]): RetoMeta | undefined {
  return retos.find((r) => r.recorrido === reto.recorrido && r.orden === reto.orden - 1);
}

/**
 * MOCK de la regla de desbloqueo del tronco común: se abren de a uno, en orden.
 * Un reto en borrador es «Próximamente» (E4) y no se puede abrir.
 * TODO(S3): gate server-side (I4). Esto solo refleja el estado, no protege nada.
 */
export function estadoDeReto(
  reto: RetoMeta,
  retos: RetoMeta[],
  p: Participante = PARTICIPANTE_EJEMPLO,
): EstadoReto {
  if (reto.estado === "borrador") return "proximamente";
  if (p.retosCompletados.includes(reto.id)) return "completado";
  if (p.retoActual === reto.id) return "en-curso";
  const anterior = retoQueFalta(reto, retos);
  if (!anterior || p.retosCompletados.includes(anterior.id)) return "disponible";
  return "bloqueado";
}

export function proximoReto(retos: RetoMeta[], p: Participante = PARTICIPANTE_EJEMPLO): RetoMeta | undefined {
  return (
    retos.find((r) => r.id === p.retoActual) ??
    retos.find((r) => estadoDeReto(r, retos, p) === "disponible")
  );
}
