/**
 * Cuestionario de la nivelación (docs/nivelacion.md §3). Solo texto e ids: lo comparten la
 * pantalla y el servidor. Los PUNTAJES viven en `score.ts` y no viajan al navegador.
 * Las respuestas se guardan por id de opción, no por texto: reescribir una frase no cambia
 * lo que ya se guardó. Si cambian las preguntas o las opciones, sube `CUESTIONARIO_VERSION`.
 */
export const CUESTIONARIO_VERSION = "1";

export type Opcion = { id: string; texto: string };

export type PreguntaNivelacion = {
  id: string;
  texto: string;
  tipo: "unica" | "multiple" | "escala" | "texto";
  opciones?: Opcion[];
  opcional?: boolean;
  escala?: { min: string; max: string };
};

export const PREGUNTAS: PreguntaNivelacion[] = [
  {
    id: "P1",
    texto: "¿En qué área trabajas?",
    tipo: "unica",
    opciones: [
      { id: "marketing", texto: "Marketing" },
      { id: "pm", texto: "Project management" },
      { id: "comunicaciones", texto: "Comunicaciones" },
      { id: "creativos", texto: "Creativos" },
      { id: "legal", texto: "Legal" },
      { id: "arquitectura", texto: "Arquitectura" },
      { id: "otra", texto: "Otra" },
    ],
  },
  {
    id: "P2",
    texto: "¿Con qué frecuencia usas herramientas de IA (Gemini, ChatGPT, Copilot u otras) en tu trabajo?",
    tipo: "unica",
    opciones: [
      { id: "nunca", texto: "Nunca" },
      { id: "alguna-vez", texto: "La probé alguna vez" },
      { id: "mensual", texto: "Algunas veces al mes" },
      { id: "semanal", texto: "Varias veces por semana" },
      { id: "diario", texto: "Todos los días" },
    ],
  },
  {
    id: "P3",
    texto: "¿Para qué la usas? Marca todas las que apliquen.",
    tipo: "multiple",
    opcional: true,
    opciones: [
      { id: "redactar", texto: "Redactar o corregir textos" },
      { id: "resumir", texto: "Resumir documentos" },
      { id: "ideas", texto: "Buscar ideas" },
      { id: "datos", texto: "Analizar datos" },
      { id: "imagenes", texto: "Crear imágenes" },
      { id: "automatizar", texto: "Automatizar tareas" },
      { id: "programar", texto: "Programar" },
    ],
  },
  {
    id: "P4",
    texto: "Cuando la IA te da una respuesta, ¿qué haces normalmente?",
    tipo: "unica",
    opciones: [
      { id: "tal-cual", texto: "La uso tal cual" },
      { id: "corrijo", texto: "La leo y corrijo lo que se ve raro" },
      { id: "verifico", texto: "Verifico los datos importantes en otra fuente" },
      { id: "justifica-y-verifico", texto: "Le pido que justifique y luego verifico" },
    ],
  },
  {
    id: "P5",
    texto: "¿Alguna vez le diste a la IA un documento o un ejemplo para que responda basándose en eso?",
    tipo: "unica",
    opciones: [
      { id: "no", texto: "No" },
      { id: "una-vez", texto: "Una vez" },
      { id: "seguido", texto: "Seguido" },
    ],
  },
  {
    id: "P6",
    texto: "¿Has armado alguna automatización (n8n, Zapier, Make, macros)?",
    tipo: "unica",
    opciones: [
      { id: "no-se-que-es", texto: "No sé qué es" },
      { id: "sabe-pero-no", texto: "Sé qué es, pero no he armado ninguna" },
      { id: "tutorial", texto: "Armé alguna siguiendo un tutorial" },
      { id: "propias", texto: "Armo las mías" },
    ],
  },
  {
    id: "P7",
    texto:
      "Le pides a la IA un resumen de un contrato y te da 5 puntos claros. ¿Qué haces antes de enviárselo a tu jefe?",
    tipo: "unica",
    opciones: [
      { id: "envio", texto: "Lo envío, se ve bien" },
      { id: "reescribo", texto: "Lo reescribo yo desde cero" },
      { id: "reviso-puntos", texto: "Reviso que los 5 puntos estén en el contrato" },
      { id: "cita-y-verifico", texto: "Le pido que cite la cláusula de cada punto y las verifico" },
    ],
  },
  {
    id: "P8",
    texto: "¿Qué tan cómodo te sientes probando una herramienta nueva sin que nadie te explique?",
    tipo: "escala",
    escala: { min: "Nada cómodo", max: "Muy cómodo" },
    opciones: ["1", "2", "3", "4", "5"].map((n) => ({ id: n, texto: n })),
  },
  {
    id: "P9",
    texto: "¿Qué es lo que más te frena para usar IA en tu trabajo?",
    tipo: "unica",
    opciones: [
      { id: "no-se-empezar", texto: "No sé por dónde empezar" },
      { id: "no-confio", texto: "No confío en las respuestas" },
      { id: "sin-tiempo", texto: "No tengo tiempo para aprender" },
      { id: "confidencialidad", texto: "Me preocupa la confidencialidad" },
      { id: "no-veo-para-que", texto: "No veo para qué me sirve" },
      { id: "nada", texto: "Nada, ya la uso" },
    ],
  },
  {
    id: "P10",
    texto: "Cuéntanos una tarea de tu semana que te gustaría que la IA hiciera por ti.",
    tipo: "texto",
    opcional: true,
  },
];

export const MAX_TEXTO_P10 = 1000;

/** Respuestas crudas: id de opción (única y escala), lista de ids (múltiple) o texto libre. */
export type Respuestas = {
  P1: string;
  P2: string;
  P3: string[];
  P4: string;
  P5: string;
  P6: string;
  P7: string;
  P8: string;
  P9: string;
  P10?: string;
};

const porId = new Map(PREGUNTAS.map((p) => [p.id, p]));

export type ResultadoValidacion = { ok: true; respuestas: Respuestas } | { ok: false; error: string };

/**
 * Valida lo que llega del cliente contra el cuestionario. Se rechaza todo lo que no sea una
 * opción conocida; nada se «corrige» en silencio salvo recortar el texto libre y quitar
 * duplicados de la lista múltiple.
 */
export function validarRespuestas(entrada: unknown): ResultadoValidacion {
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) {
    return { ok: false, error: "Faltan las respuestas." };
  }
  const crudo = entrada as Record<string, unknown>;
  for (const clave of Object.keys(crudo)) {
    if (!porId.has(clave)) return { ok: false, error: `Respuesta desconocida: ${clave}.` };
  }
  const salida: Record<string, string | string[]> = {};
  for (const p of PREGUNTAS) {
    const valor = crudo[p.id];
    if (p.tipo === "texto") {
      if (valor === undefined || valor === null || valor === "") continue;
      if (typeof valor !== "string") return { ok: false, error: `La respuesta ${p.id} no es texto.` };
      const t = valor.trim();
      if (t.length > MAX_TEXTO_P10) return { ok: false, error: "Tu respuesta es muy larga. Acórtala un poco." };
      if (t) salida[p.id] = t;
      continue;
    }
    const validas = new Set((p.opciones ?? []).map((o) => o.id));
    if (p.tipo === "multiple") {
      const lista = valor === undefined ? [] : valor;
      if (!Array.isArray(lista) || lista.some((x) => typeof x !== "string" || !validas.has(x))) {
        return { ok: false, error: `La respuesta ${p.id} no es válida.` };
      }
      salida[p.id] = [...new Set(lista as string[])];
      continue;
    }
    if (typeof valor !== "string" || !validas.has(valor)) {
      return { ok: false, error: `Falta responder la pregunta ${p.id}.` };
    }
    salida[p.id] = valor;
  }
  return { ok: true, respuestas: salida as unknown as Respuestas };
}
