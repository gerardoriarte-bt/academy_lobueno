import type { EstadoReto, Participante, Reto } from "./tipos";
import { RETOS } from "./retos";

/** MOCK (V0): persona de ejemplo con progreso parcial. No es una persona real. */
export const PARTICIPANTE_EJEMPLO: Participante = {
  nombre: "Camila",
  area: "Marketing",
  retosCompletados: ["prompts-que-sirven"],
  retoActual: "tu-primer-bot",
  pasosHechos: {
    "prompts-que-sirven": ["pedido-vago", "agregar-contexto", "pedir-fuente"],
    "tu-primer-bot": ["duplicar-plantilla", "abrir-chat"],
  },
};

export const CONTACTO_GER = {
  nombre: "Ger",
  correo: "ger@example.com",
};

/**
 * MOCK de la regla de desbloqueo del tronco común: se abren de a uno, en orden.
 * TODO(S3): gate server-side (I4). Esto solo refleja el estado, no protege nada.
 */
export function estadoDeReto(reto: Reto, p: Participante = PARTICIPANTE_EJEMPLO): EstadoReto {
  if (p.retosCompletados.includes(reto.id)) return "completado";
  if (p.retoActual === reto.id) return "en-curso";
  const anterior = RETOS.find((r) => r.orden === reto.orden - 1);
  if (!anterior || p.retosCompletados.includes(anterior.id)) return "disponible";
  return "bloqueado";
}

/** Reto previo que falta para abrir uno bloqueado. */
export function retoQueFalta(reto: Reto): Reto | undefined {
  return RETOS.find((r) => r.orden === reto.orden - 1);
}

export function proximoReto(p: Participante = PARTICIPANTE_EJEMPLO): Reto | undefined {
  return (
    RETOS.find((r) => r.id === p.retoActual) ??
    RETOS.find((r) => estadoDeReto(r, p) === "disponible")
  );
}
