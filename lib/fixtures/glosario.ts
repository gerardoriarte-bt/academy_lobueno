import type { TerminoGlosario } from "./tipos";

/** MOCK (V0): el glosario real vive en content/glosario.yml (S3). */
export const GLOSARIO: Record<string, TerminoGlosario> = {
  prompt: {
    termino: "prompt",
    corta: "El texto que le escribes a la IA para pedirle algo.",
    larga:
      "Mientras más claro sea tu prompt (quién eres, qué necesitas y cómo lo quieres), mejor será la respuesta.",
  },
  workflow: {
    termino: "workflow",
    corta: "Una receta de pasos que n8n sigue sola, de principio a fin.",
    larga:
      "Cada workflow es una lista de cajas unidas por líneas. Tú armas la receta una vez y n8n la repite cuando la necesites.",
  },
  nodo: {
    termino: "nodo",
    corta: "Cada caja de un workflow. Hace una sola tarea.",
    larga:
      "Por ejemplo, una caja recibe tu mensaje y otra se lo pasa a la IA. Las líneas entre cajas indican el orden.",
  },
  credencial: {
    termino: "credencial",
    corta: "La llave que permite a n8n usar un servicio por ti.",
    larga:
      "Las credenciales las administra Ger. Nunca las cambies ni las copies; si algo falla con una, avísale.",
  },
};
