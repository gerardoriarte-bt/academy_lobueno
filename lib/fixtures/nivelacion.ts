/**
 * MOCK (V0): preguntas de docs/nivelacion.md §3 (borrador). Sin puntajes: el scoring
 * real (lib/nivelacion/score.ts) es S5.
 */

export type PreguntaNivelacion = {
  id: string;
  texto: string;
  tipo: "unica" | "multiple" | "escala" | "texto";
  opciones?: string[];
  opcional?: boolean;
  escala?: { min: string; max: string };
};

export const PREGUNTAS_NIVELACION: PreguntaNivelacion[] = [
  {
    id: "P1",
    texto: "¿En qué área trabajas?",
    tipo: "unica",
    opciones: [
      "Marketing",
      "Project management",
      "Comunicaciones",
      "Creativos",
      "Legal",
      "Arquitectura",
      "Otra",
    ],
  },
  {
    id: "P2",
    texto:
      "¿Con qué frecuencia usas herramientas de IA (Gemini, ChatGPT, Copilot u otras) en tu trabajo?",
    tipo: "unica",
    opciones: [
      "Nunca",
      "La probé alguna vez",
      "Algunas veces al mes",
      "Varias veces por semana",
      "Todos los días",
    ],
  },
  {
    id: "P3",
    texto: "¿Para qué la usas? Marca todas las que apliquen.",
    tipo: "multiple",
    opciones: [
      "Redactar o corregir textos",
      "Resumir documentos",
      "Buscar ideas",
      "Analizar datos",
      "Crear imágenes",
      "Automatizar tareas",
      "Programar",
    ],
    opcional: true,
  },
  {
    id: "P4",
    texto: "Cuando la IA te da una respuesta, ¿qué haces normalmente?",
    tipo: "unica",
    opciones: [
      "La uso tal cual",
      "La leo y corrijo lo que se ve raro",
      "Verifico los datos importantes en otra fuente",
      "Le pido que justifique y luego verifico",
    ],
  },
  {
    id: "P5",
    texto:
      "¿Alguna vez le diste a la IA un documento o un ejemplo para que responda basándose en eso?",
    tipo: "unica",
    opciones: ["No", "Una vez", "Seguido"],
  },
  {
    id: "P6",
    texto: "¿Has armado alguna automatización (n8n, Zapier, Make, macros)?",
    tipo: "unica",
    opciones: [
      "No sé qué es",
      "Sé qué es, pero no he armado ninguna",
      "Armé alguna siguiendo un tutorial",
      "Armo las mías",
    ],
  },
  {
    id: "P7",
    texto:
      "Le pides a la IA un resumen de un contrato y te da 5 puntos claros. ¿Qué haces antes de enviárselo a tu jefe?",
    tipo: "unica",
    opciones: [
      "Lo envío, se ve bien",
      "Lo reescribo yo desde cero",
      "Reviso que los 5 puntos estén en el contrato",
      "Le pido que cite la cláusula de cada punto y las verifico",
    ],
  },
  {
    id: "P8",
    texto: "¿Qué tan cómodo te sientes probando una herramienta nueva sin que nadie te explique?",
    tipo: "escala",
    opciones: ["1", "2", "3", "4", "5"],
    escala: { min: "Nada cómodo", max: "Muy cómodo" },
  },
  {
    id: "P9",
    texto: "¿Qué es lo que más te frena para usar IA en tu trabajo?",
    tipo: "unica",
    opciones: [
      "No sé por dónde empezar",
      "No confío en las respuestas",
      "No tengo tiempo para aprender",
      "Me preocupa la confidencialidad",
      "No veo para qué me sirve",
      "Nada, ya la uso",
    ],
  },
  {
    id: "P10",
    texto: "Cuéntanos una tarea de tu semana que te gustaría que la IA hiciera por ti.",
    tipo: "texto",
    opcional: true,
  },
];
