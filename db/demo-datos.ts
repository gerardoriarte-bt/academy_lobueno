/**
 * Datos FICTICIOS de la demo (`pnpm db:seed:demo`). Sin dependencias: lo importan el seed (dentro de la
 * imagen de demo) y los tests, que comprueban que las respuestas son válidas para el cuestionario vigente
 * y que nivel/uso/criterio salen del scoring vigente. Nadie real: solo @academia.test.
 */

export const DEMO_SUPERADMIN = { email: "ger-demo@academia.test", nombre: "Ger (demo)" } as const;

export type PersonaDemo = {
  email: string;
  nombre: string;
  area: string;
  empresa: string;
  nivel: number;
  uso: number;
  criterio: number;
  respuestas: Record<string, unknown>;
};

export const DEMO_PARTICIPANTES: PersonaDemo[] = [
  {
    email: "camila-demo@academia.test",
    nombre: "Camila Rojas",
    area: "marketing",
    empresa: "lo-bueno",
    nivel: 3,
    uso: 11,
    criterio: 6,
    respuestas: {
      "E1": "marketing",
      "EMPRESA": "lo-bueno",
      "E2": "no",
      "E3": "dias-5",
      "E4": {
        "gemini": "personal",
        "chatgpt": "no",
        "claude": "empresa",
        "copilot": "no",
        "otra": "empresa"
      },
      "E5": "Redactar un correo a un cliente",
      "E6": [
        "redactar",
        "resumir",
        "ideas",
        "datos",
        "imagenes-video"
      ],
      "E7": "automatizaciones",
      "E8": "justifica-y-verifico",
      "E9": "cita-y-verifico",
      "E10": "reviso-reglas",
      "E11": "no",
      "E12": "mas-5h",
      "E13": "no-se-habla",
      "E14": "nada",
      "E15": "2h-o-mas",
      "E17": "no"
    },
  },
  {
    email: "mateo-demo@academia.test",
    nombre: "Mateo Vargas",
    area: "marketing",
    empresa: "lo-bueno",
    nivel: 2,
    uso: 6,
    criterio: 4,
    respuestas: {
      "E1": "marketing",
      "EMPRESA": "lo-bueno",
      "E2": "no",
      "E3": "dias-2",
      "E4": {
        "gemini": "empresa",
        "chatgpt": "no",
        "claude": "empresa",
        "copilot": "no",
        "otra": "empresa"
      },
      "E5": "Ideas para una campaña",
      "E6": [
        "redactar",
        "resumir",
        "ideas"
      ],
      "E7": "contexto-ejemplos",
      "E8": "verifico",
      "E9": "reviso-puntos",
      "E10": "quito-datos",
      "E11": "mas-o-menos",
      "E12": "1-3h",
      "E13": "desconfianza",
      "E14": "confidencialidad",
      "E15": "1h",
      "E17": "tal-vez"
    },
  },
  {
    email: "valentina-demo@academia.test",
    nombre: "Valentina Ortiz",
    area: "marketing",
    empresa: "buentipo",
    nivel: 1,
    uso: 1,
    criterio: 0,
    respuestas: {
      "E1": "marketing",
      "EMPRESA": "buentipo",
      "E2": "si",
      "E3": "dias-0",
      "E4": {
        "gemini": "no",
        "chatgpt": "no",
        "claude": "no",
        "copilot": "no",
        "otra": "no"
      },
      "E5": "Resumir actas de reunión",
      "E6": [
        "redactar"
      ],
      "E7": "no-uso",
      "E8": "tal-cual",
      "E9": "envio",
      "E10": "pego-tal-cual",
      "E11": "si",
      "E12": "nada",
      "E13": "fomenta",
      "E14": "no-se-empezar",
      "E15": "nada",
      "E17": "si"
    },
  },
  {
    email: "santiago-demo@academia.test",
    nombre: "Santiago Pardo",
    area: "pm",
    empresa: "lo-bueno",
    nivel: 2,
    uso: 6,
    criterio: 4,
    respuestas: {
      "E1": "pm",
      "EMPRESA": "lo-bueno",
      "E2": "no",
      "E3": "dias-2",
      "E4": {
        "gemini": "empresa",
        "chatgpt": "no",
        "claude": "empresa",
        "copilot": "no",
        "otra": "empresa"
      },
      "E5": "Ideas para una campaña",
      "E6": [
        "redactar",
        "resumir",
        "ideas"
      ],
      "E7": "contexto-ejemplos",
      "E8": "verifico",
      "E9": "reviso-puntos",
      "E10": "quito-datos",
      "E11": "mas-o-menos",
      "E12": "1-3h",
      "E13": "desconfianza",
      "E14": "confidencialidad",
      "E15": "1h",
      "E17": "tal-vez"
    },
  },
  {
    email: "daniela-demo@academia.test",
    nombre: "Daniela Cruz",
    area: "pm",
    empresa: "buentipo",
    nivel: 3,
    uso: 11,
    criterio: 6,
    respuestas: {
      "E1": "pm",
      "EMPRESA": "buentipo",
      "E2": "no",
      "E3": "dias-5",
      "E4": {
        "gemini": "personal",
        "chatgpt": "no",
        "claude": "empresa",
        "copilot": "no",
        "otra": "empresa"
      },
      "E5": "Redactar un correo a un cliente",
      "E6": [
        "redactar",
        "resumir",
        "ideas",
        "datos",
        "imagenes-video"
      ],
      "E7": "automatizaciones",
      "E8": "justifica-y-verifico",
      "E9": "cita-y-verifico",
      "E10": "reviso-reglas",
      "E11": "no",
      "E12": "mas-5h",
      "E13": "no-se-habla",
      "E14": "nada",
      "E15": "2h-o-mas",
      "E17": "no"
    },
  },
  {
    email: "julian-demo@academia.test",
    nombre: "Julián Herrera",
    area: "comunicaciones",
    empresa: "tres-remos",
    nivel: 2,
    uso: 6,
    criterio: 4,
    respuestas: {
      "E1": "comunicaciones",
      "EMPRESA": "tres-remos",
      "E2": "no",
      "E3": "dias-2",
      "E4": {
        "gemini": "empresa",
        "chatgpt": "no",
        "claude": "empresa",
        "copilot": "no",
        "otra": "empresa"
      },
      "E5": "Ideas para una campaña",
      "E6": [
        "redactar",
        "resumir",
        "ideas"
      ],
      "E7": "contexto-ejemplos",
      "E8": "verifico",
      "E9": "reviso-puntos",
      "E10": "quito-datos",
      "E11": "mas-o-menos",
      "E12": "1-3h",
      "E13": "desconfianza",
      "E14": "confidencialidad",
      "E15": "1h",
      "E17": "tal-vez"
    },
  },
  {
    email: "laura-demo@academia.test",
    nombre: "Laura Mejía",
    area: "creativos",
    empresa: "buentipo",
    nivel: 1,
    uso: 1,
    criterio: 0,
    respuestas: {
      "E1": "creativos",
      "EMPRESA": "buentipo",
      "E2": "si",
      "E3": "dias-0",
      "E4": {
        "gemini": "no",
        "chatgpt": "no",
        "claude": "no",
        "copilot": "no",
        "otra": "no"
      },
      "E5": "Resumir actas de reunión",
      "E6": [
        "redactar"
      ],
      "E7": "no-uso",
      "E8": "tal-cual",
      "E9": "envio",
      "E10": "pego-tal-cual",
      "E11": "si",
      "E12": "nada",
      "E13": "fomenta",
      "E14": "no-se-empezar",
      "E15": "nada",
      "E17": "si"
    },
  },
  {
    email: "andres-demo@academia.test",
    nombre: "Andrés Quintero",
    area: "legal",
    empresa: "antpack",
    nivel: 1,
    uso: 1,
    criterio: 0,
    respuestas: {
      "E1": "legal",
      "EMPRESA": "antpack",
      "E2": "si",
      "E3": "dias-0",
      "E4": {
        "gemini": "no",
        "chatgpt": "no",
        "claude": "no",
        "copilot": "no",
        "otra": "no"
      },
      "E5": "Resumir actas de reunión",
      "E6": [
        "redactar"
      ],
      "E7": "no-uso",
      "E8": "tal-cual",
      "E9": "envio",
      "E10": "pego-tal-cual",
      "E11": "si",
      "E12": "nada",
      "E13": "fomenta",
      "E14": "no-se-empezar",
      "E15": "nada",
      "E17": "si"
    },
  },
];

export const DEMO_EMAILS: string[] = [DEMO_SUPERADMIN.email, ...DEMO_PARTICIPANTES.map((p) => p.email)];

/** Pasos del tronco común (ids estables del MDX). */
const T1 = ["abrir-gemini", "pedido-como-siempre", "formula-5-partes", "comparar", "ajustar", "plantilla"];
const T2 = ["elegir-documentos", "crear-cuaderno", "agregar-fuentes", "primera-pregunta", "verificar-cita", "cruzar-documentos", "pregunta-trampa", "guardar-nota"];
const T3 = ["elegir-tarea", "llenar-plantilla", "crear-gem", "pegar-instrucciones", "cargar-conocimiento", "guardar-gem", "caso-normal", "caso-incompleto", "caso-trampa", "ajustar-instrucciones"];

export const RETOS_DEMO = {
  t1: { slug: "prompts-que-sirven", id: "prompts-que-sirven", version: 1 },
  t2: { slug: "tu-cuaderno-de-consulta", id: "tu-cuaderno-de-consulta", version: 1 },
  t3: { slug: "tu-primer-asistente", id: "tu-primer-asistente", version: 1 },
} as const;

/** Avance por persona: reto → ids de los pasos hechos. */
export const PROGRESO_DEMO: { persona: string; reto: keyof typeof RETOS_DEMO; pasos: string[] }[] = [
  { persona: "camila-demo@academia.test", reto: "t1", pasos: T1 },
  { persona: "camila-demo@academia.test", reto: "t2", pasos: T2 },
  { persona: "camila-demo@academia.test", reto: "t3", pasos: T3.slice(0, 4) },
  { persona: "mateo-demo@academia.test", reto: "t1", pasos: T1 },
  { persona: "valentina-demo@academia.test", reto: "t1", pasos: T1 },
  { persona: "santiago-demo@academia.test", reto: "t1", pasos: T1.slice(0, 4) },
  { persona: "daniela-demo@academia.test", reto: "t1", pasos: T1.slice(0, 2) },
  { persona: "julian-demo@academia.test", reto: "t1", pasos: T1 },
  { persona: "julian-demo@academia.test", reto: "t2", pasos: T2 },
  { persona: "julian-demo@academia.test", reto: "t3", pasos: T3 },
  { persona: "andres-demo@academia.test", reto: "t1", pasos: T1.slice(0, 1) },
];

/** Entregas de texto o link (sin imágenes: no hay bucket que poblar). */
export const ENTREGAS_DEMO: {
  persona: string;
  reto: keyof typeof RETOS_DEMO;
  tipo: "texto" | "link";
  contenido: string;
  estado: "enviada" | "aprobada" | "ajuste_pedido";
  comentario?: string;
}[] = [
  {
    persona: "camila-demo@academia.test",
    reto: "t1",
    tipo: "texto",
    contenido:
      "Antes: «Escribe un correo para el cliente». Después: usé la fórmula de 5 partes con rol, contexto, tarea, formato y tono. El resultado necesitó dos cambios menores en vez de reescribirlo todo. Guardé mi plantilla.",
    estado: "aprobada",
    comentario: "Muy buen antes y después. Tu plantilla ya sirve para el equipo.",
  },
  {
    persona: "camila-demo@academia.test",
    reto: "t2",
    tipo: "texto",
    contenido: "Cargué tres documentos de muestra y le hice la pregunta trampa: admitió que no tenía el dato. Guardé la nota con la cita verificada.",
    estado: "aprobada",
    comentario: "Excelente: verificaste la cita antes de confiar en la respuesta.",
  },
  {
    persona: "julian-demo@academia.test",
    reto: "t1",
    tipo: "link",
    contenido: "https://docs.example.com/plantilla-de-prompt-julian",
    estado: "aprobada",
    comentario: "Quedó clara y reutilizable.",
  },
  {
    persona: "julian-demo@academia.test",
    reto: "t2",
    tipo: "texto",
    contenido: "Mi cuaderno responde con citas y, cuando le pregunto algo que no está en las fuentes, lo dice. Probé con dos documentos a la vez.",
    estado: "aprobada",
  },
  {
    persona: "julian-demo@academia.test",
    reto: "t3",
    tipo: "link",
    contenido: "https://docs.example.com/mi-primer-asistente",
    estado: "enviada",
  },
  {
    persona: "valentina-demo@academia.test",
    reto: "t1",
    tipo: "texto",
    contenido: "Escribí mi plantilla con las 5 partes para los correos de seguimiento.",
    estado: "ajuste_pedido",
    comentario: "Falta el «antes y después»: pega la respuesta que obtuviste sin la fórmula y la que obtuviste con ella para poder compararlas.",
  },
  {
    persona: "mateo-demo@academia.test",
    reto: "t1",
    tipo: "texto",
    contenido: "Probé la fórmula con un resumen de acta. Mi plantilla quedó con las 5 partes y un ejemplo del tono que quiero.",
    estado: "enviada",
  },
];

export const ME_TRABE_DEMO = [
  {
    persona: "daniela-demo@academia.test",
    reto: "t1" as const,
    pasoId: "formula-5-partes",
    motivo: "no-entiendo",
    texto: "No me queda claro qué va en la parte de contexto.",
  },
  {
    persona: "andres-demo@academia.test",
    reto: "t1" as const,
    pasoId: "abrir-gemini",
    motivo: "no-encuentro-boton",
    texto: null,
  },
];
