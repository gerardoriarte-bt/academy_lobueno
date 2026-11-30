/** MOCK (V0): personas y entregas de ejemplo para el panel admin. Nada real. */

export type PersonaFila = {
  id: string;
  nombre: string;
  area: string;
  retoActual: string;
  pasoActual: string;
  ultimaActividad: string;
  ultimoMeTrabe: string | null;
};

export const PERSONAS_EJEMPLO: PersonaFila[] = [
  {
    id: "p1",
    nombre: "Camila (ejemplo)",
    area: "Marketing",
    retoActual: "2 · Tu primer bot",
    pasoActual: "Paso 3 de 6 · Pega tu texto de referencia",
    ultimaActividad: "Hoy",
    ultimoMeTrabe: null,
  },
  {
    id: "p2",
    nombre: "Andrés (ejemplo)",
    area: "Legal",
    retoActual: "2 · Tu primer bot",
    pasoActual: "Paso 2 de 6 · Abre el chat de tu bot",
    ultimaActividad: "Hace 9 días",
    ultimoMeTrabe: "Paso 2 · «No me aparece el botón Open chat»",
  },
  {
    id: "p3",
    nombre: "Valentina (ejemplo)",
    area: "Creativos",
    retoActual: "1 · Prompts que sirven",
    pasoActual: "Paso 1 de 3 · Haz un pedido vago",
    ultimaActividad: "Hace 2 días",
    ultimoMeTrabe: null,
  },
  {
    id: "p4",
    nombre: "Mateo (ejemplo)",
    area: "Project management",
    retoActual: "3 · Automatiza un mail",
    pasoActual: "Paso 2 de 3 · Escribe tu correo",
    ultimaActividad: "Ayer",
    ultimoMeTrabe: "Paso 1 · «No encuentro la plantilla»",
  },
];

export type EntregaFila = {
  id: string;
  persona: string;
  reto: string;
  tipo: "imagen" | "link" | "texto";
  resumen: string;
  enviada: string;
};

export const ENTREGAS_EJEMPLO: EntregaFila[] = [
  {
    id: "e1",
    persona: "Camila (ejemplo)",
    reto: "1 · Prompts que sirven",
    tipo: "texto",
    resumen: "«Actúa como jefa de marketing y resume este brief en 5 líneas…»",
    enviada: "Hace 3 días",
  },
  {
    id: "e2",
    persona: "Mateo (ejemplo)",
    reto: "2 · Tu primer bot",
    tipo: "imagen",
    resumen: "Captura del chat con tres respuestas.",
    enviada: "Hace 1 día",
  },
  {
    id: "e3",
    persona: "Valentina (ejemplo)",
    reto: "1 · Prompts que sirven",
    tipo: "texto",
    resumen: "«Le pedí que justificara y verifiqué dos datos en la fuente.»",
    enviada: "Hoy",
  },
];
