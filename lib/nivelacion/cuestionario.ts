/**
 * Evaluación inicial v2 (docs/nivelacion.md, entrega 2026-12-01g). Solo texto e ids: lo comparten la
 * pantalla y el servidor. Los PUNTAJES viven en `score.ts` y no viajan al navegador.
 * Las respuestas se guardan por id de opción, no por texto: reescribir una frase no cambia
 * lo que ya se guardó. Si cambian las preguntas o las opciones, sube `CUESTIONARIO_VERSION`.
 * La v1 (P1…P10) la retiramos: nadie la respondió.
 * v3: la pregunta de empresa (`EMPRESA`, segunda en el orden, sin renumerar E2–E17) y el texto de «Otra»
 * en E1 y EMPRESA (`E1_otra`, `EMPRESA_otra`). El puntaje no cambia (`SCORING_VERSION` sigue en 2).
 */
export const CUESTIONARIO_VERSION = "3";

export type Opcion = { id: string; texto: string };

export type PreguntaNivelacion = {
  id: string;
  texto: string;
  tipo: "unica" | "multiple" | "grilla" | "texto";
  opciones?: Opcion[];
  opcional?: boolean;
  /** Solo `grilla`: una fila por herramienta, una columna por tipo de cuenta. */
  filas?: Opcion[];
  columnas?: Opcion[];
  /** Texto que se muestra antes de la pregunta (privacidad de E4). */
  nota?: string;
  /** Si elige la opción «otra», se pide escribir cuál: va en la clave `<id>_otra` de las respuestas. */
  otraTexto?: { clave: string; etiqueta: string };
};

/** «Otra» con texto: obligatorio entre 2 y 80 caracteres, recortado. */
export const OTRA_MIN = 2;
export const OTRA_MAX = 80;
export const ID_OTRA = "otra";

/** Normaliza el texto de «Otra»: sin controles, espacios colapsados y recortado. */
export const normalizarOtra = (t: string): string =>
  t.replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim();

/** Cómo se muestra el área o la empresa de una persona: «Otra: Finanzas» (el texto va como texto, nunca como HTML). */
export const etiquetaConOtra = (etiqueta: string, texto: unknown): string =>
  typeof texto === "string" && texto.trim() ? `${etiqueta}: ${texto.trim()}` : etiqueta;

export const NOTA_PRIVACIDAD_E4 =
  "Tus respuestas sobre herramientas y cuentas solo se ven agrupadas por área. No es para controlar: es para saber qué herramientas necesita el equipo.";

/** Misma taxonomía que `lib/content/taxonomia.ts` (D8) más «Otra». */
export const OPCIONES_AREA: Opcion[] = [
  { id: "marketing", texto: "Marketing" },
  { id: "pm", texto: "Project management" },
  { id: "comunicaciones", texto: "Comunicaciones" },
  { id: "creativos", texto: "Creativos" },
  { id: "legal", texto: "Legal" },
  { id: "otra", texto: "Otra" },
];

/** Empresas del grupo. «Otra» abre un texto y en el reporte nunca va sola (se junta en «Otras empresas»). */
export const OPCIONES_EMPRESA: Opcion[] = [
  { id: "lo-bueno", texto: "Lo Bueno" },
  { id: "buentipo", texto: "Buentipo" },
  { id: "tres-remos", texto: "3///Remos" },
  { id: "antpack", texto: "Antpack" },
  { id: "percival", texto: "Percival" },
  { id: "hermano", texto: "Hermano" },
  { id: "otra", texto: "Otra" },
];
export const EMPRESAS = OPCIONES_EMPRESA.filter((o) => o.id !== ID_OTRA).map((o) => o.id);
export const EMPRESA_LABEL: Record<string, string> = Object.fromEntries(OPCIONES_EMPRESA.map((o) => [o.id, o.texto]));

export const PREGUNTAS: PreguntaNivelacion[] = [
  {
    id: "E1",
    texto: "¿En qué área trabajas?",
    tipo: "unica",
    opciones: OPCIONES_AREA,
    otraTexto: { clave: "E1_otra", etiqueta: "¿Cuál es tu área?" },
  },
  {
    id: "EMPRESA",
    texto: "¿En qué empresa del grupo trabajas?",
    tipo: "unica",
    opciones: OPCIONES_EMPRESA,
    otraTexto: { clave: "EMPRESA_otra", etiqueta: "¿Cuál es tu empresa?" },
  },
  {
    id: "E2",
    texto: "¿Lideras un equipo?",
    tipo: "unica",
    opciones: [
      { id: "si", texto: "Sí" },
      { id: "no", texto: "No" },
    ],
  },
  {
    id: "E3",
    texto: "¿Cuántos días de la semana pasada usaste IA en tu trabajo?",
    tipo: "unica",
    opciones: [
      { id: "dias-0", texto: "0 días" },
      { id: "dias-1", texto: "1 día" },
      { id: "dias-2", texto: "2 días" },
      { id: "dias-3-4", texto: "3 o 4 días" },
      { id: "dias-5", texto: "Los 5 días" },
    ],
  },
  {
    id: "E4",
    texto: "¿Qué herramientas de IA usaste en el último mes, y con qué cuenta?",
    tipo: "grilla",
    nota: NOTA_PRIVACIDAD_E4,
    filas: [
      { id: "gemini", texto: "Gemini" },
      { id: "chatgpt", texto: "ChatGPT" },
      { id: "claude", texto: "Claude" },
      { id: "copilot", texto: "Copilot" },
      { id: "otra", texto: "Otra" },
    ],
    columnas: [
      { id: "no", texto: "No la usé" },
      { id: "empresa", texto: "Cuenta de la empresa" },
      { id: "personal", texto: "Cuenta personal" },
    ],
  },
  {
    id: "E5",
    texto: "La última vez que usaste IA en el trabajo, ¿para qué fue?",
    tipo: "texto",
    opcional: true,
  },
  {
    id: "E6",
    texto: "¿Para qué la usas? Marca todas las que apliquen.",
    tipo: "multiple",
    opcional: true,
    opciones: [
      { id: "redactar", texto: "Redactar o corregir textos" },
      { id: "resumir", texto: "Resumir o analizar documentos" },
      { id: "ideas", texto: "Buscar ideas" },
      { id: "datos", texto: "Analizar datos" },
      { id: "imagenes-video", texto: "Crear imágenes o video" },
      { id: "asistentes", texto: "Asistentes con instrucciones fijas (Gems o proyectos)" },
      { id: "automatizaciones", texto: "Automatizaciones o agentes" },
    ],
  },
  {
    id: "E7",
    texto: "¿Qué frase describe mejor cómo usas la IA hoy?",
    tipo: "unica",
    opciones: [
      { id: "no-uso", texto: "No la uso" },
      { id: "preguntas-sueltas", texto: "Le hago preguntas sueltas, como a un buscador" },
      { id: "contexto-ejemplos", texto: "Le doy contexto y ejemplos para tareas de mi trabajo" },
      { id: "asistentes-plantillas", texto: "Tengo asistentes o plantillas armados que reuso" },
      { id: "automatizaciones", texto: "Tengo automatizaciones o agentes que trabajan solos" },
    ],
  },
  {
    id: "E8",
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
    id: "E9",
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
    id: "E10",
    texto:
      "Necesitas resumir rápido un documento de un cliente que tiene nombres, teléfonos y montos. ¿Qué haces?",
    tipo: "unica",
    opciones: [
      { id: "pego-tal-cual", texto: "Lo pego tal cual en la IA que tenga a mano" },
      { id: "pego-empresa", texto: "Lo pego en la IA de la empresa" },
      { id: "quito-datos", texto: "Quito los nombres, teléfonos y montos, y uso la IA de la empresa" },
      { id: "reviso-reglas", texto: "Reviso las reglas de datos y, si no se puede, no lo uso" },
    ],
  },
  {
    id: "E11",
    texto: "¿Sabes qué información de la empresa y de los clientes puedes usar con IA?",
    tipo: "unica",
    opciones: [
      { id: "si", texto: "Sí, lo tengo claro" },
      { id: "mas-o-menos", texto: "Más o menos" },
      { id: "no", texto: "No" },
    ],
  },
  {
    id: "E12",
    texto: "En una semana normal, ¿cuánto tiempo te ahorra la IA?",
    tipo: "unica",
    opciones: [
      { id: "nada", texto: "Nada" },
      { id: "menos-1h", texto: "Menos de 1 hora" },
      { id: "1-3h", texto: "De 1 a 3 horas" },
      { id: "3-5h", texto: "De 3 a 5 horas" },
      { id: "mas-5h", texto: "Más de 5 horas" },
    ],
  },
  {
    id: "E13",
    texto: "En tu equipo, el uso de IA…",
    tipo: "unica",
    opciones: [
      { id: "fomenta", texto: "Se fomenta y se comparte lo que funciona" },
      { id: "cada-uno", texto: "Se permite, pero cada uno por su lado" },
      { id: "desconfianza", texto: "Genera desconfianza" },
      { id: "no-se-habla", texto: "No se habla del tema" },
    ],
  },
  {
    id: "E14",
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
    id: "E15",
    texto: "¿Cuánto tiempo por semana podrías dedicar a aprender?",
    tipo: "unica",
    opciones: [
      { id: "nada", texto: "Nada" },
      { id: "30min", texto: "30 minutos" },
      { id: "1h", texto: "1 hora" },
      { id: "2h-o-mas", texto: "2 horas o más" },
    ],
  },
  {
    id: "E16",
    texto: "Cuéntanos una tarea de tu semana que te gustaría que la IA hiciera por ti.",
    tipo: "texto",
    opcional: true,
  },
  {
    id: "E17",
    texto: "¿Te gustaría ser referente de IA en tu área (probar cosas primero y ayudar a otros)?",
    tipo: "unica",
    opciones: [
      { id: "si", texto: "Sí" },
      { id: "tal-vez", texto: "Tal vez" },
      { id: "no", texto: "No" },
    ],
  },
];

export const MAX_TEXTO = 1000;

/** Grilla de E4: herramienta → «no» | «empresa» | «personal». */
export type GrillaHerramientas = Record<string, string>;

/**
 * Respuestas crudas: id de opción (única), lista de ids (múltiple), grilla (E4) o texto libre.
 * E5, E6 y E16 son opcionales: E6 vacía puntúa 0 y E5/E16 pueden faltar.
 */
export type Respuestas = {
  E1: string;
  /** Solo si E1 = «otra»: cuál es su área (2 a 80 caracteres). */
  E1_otra?: string;
  EMPRESA: string;
  /** Solo si EMPRESA = «otra»: cuál es su empresa (2 a 80 caracteres). */
  EMPRESA_otra?: string;
  E2: string;
  E3: string;
  E4: GrillaHerramientas;
  E5?: string;
  E6: string[];
  E7: string;
  E8: string;
  E9: string;
  E10: string;
  E11: string;
  E12: string;
  E13: string;
  E14: string;
  E15: string;
  E16?: string;
  E17: string;
};

export type ValorRespuesta = string | string[] | GrillaHerramientas;

const porId = new Map(PREGUNTAS.map((p) => [p.id, p]));

export type ResultadoValidacion = { ok: true; respuestas: Respuestas } | { ok: false; error: string };

const esObjetoPlano = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);

/**
 * Valida lo que llega del cliente contra el cuestionario. Se rechaza todo lo que no sea una
 * opción conocida; nada se «corrige» en silencio salvo recortar el texto libre y quitar
 * duplicados de la lista múltiple.
 */
export function validarRespuestas(entrada: unknown): ResultadoValidacion {
  if (!esObjetoPlano(entrada)) return { ok: false, error: "Faltan las respuestas." };
  const crudo = entrada;
  const clavesOtra = new Set(PREGUNTAS.flatMap((p) => (p.otraTexto ? [p.otraTexto.clave] : [])));
  for (const clave of Object.keys(crudo)) {
    if (!porId.has(clave) && !clavesOtra.has(clave)) return { ok: false, error: `Respuesta desconocida: ${clave}.` };
  }
  const salida: Record<string, ValorRespuesta> = {};
  for (const p of PREGUNTAS) {
    const valor = Object.hasOwn(crudo, p.id) ? crudo[p.id] : undefined;
    if (p.tipo === "texto") {
      if (valor === undefined || valor === null || valor === "") continue;
      if (typeof valor !== "string") return { ok: false, error: `La respuesta ${p.id} no es texto.` };
      const t = valor.trim();
      if (t.length > MAX_TEXTO) return { ok: false, error: "Tu respuesta es muy larga. Acórtala un poco." };
      if (t) salida[p.id] = t;
      continue;
    }
    if (p.tipo === "grilla") {
      if (!esObjetoPlano(valor)) return { ok: false, error: `Falta responder la pregunta ${p.id}.` };
      const filas = p.filas ?? [];
      const columnas = new Set((p.columnas ?? []).map((c) => c.id));
      const validas = new Set(filas.map((f) => f.id));
      if (Object.keys(valor).some((k) => !validas.has(k))) return { ok: false, error: `La respuesta ${p.id} no es válida.` };
      const g: GrillaHerramientas = {};
      for (const f of filas) {
        const v = Object.hasOwn(valor, f.id) ? valor[f.id] : undefined;
        if (typeof v !== "string" || !columnas.has(v)) return { ok: false, error: `Falta responder la pregunta ${p.id}.` };
        g[f.id] = v;
      }
      salida[p.id] = g;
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
    if (p.otraTexto) {
      const { clave } = p.otraTexto;
      const crudoOtra = Object.hasOwn(crudo, clave) ? crudo[clave] : undefined;
      const hayTexto = crudoOtra !== undefined && crudoOtra !== null && crudoOtra !== "";
      if (valor !== ID_OTRA) {
        // El texto solo existe con «Otra»: no se guarda texto huérfano.
        if (hayTexto) return { ok: false, error: `La respuesta ${clave} solo aplica si eliges «Otra».` };
      } else {
        if (typeof crudoOtra !== "string") return { ok: false, error: "Escribe cuál es (entre 2 y 80 caracteres)." };
        const t = normalizarOtra(crudoOtra);
        if (t.length < OTRA_MIN || t.length > OTRA_MAX) {
          return { ok: false, error: "Escribe cuál es (entre 2 y 80 caracteres)." };
        }
        salida[clave] = t;
      }
    }
  }
  return { ok: true, respuestas: salida as unknown as Respuestas };
}
