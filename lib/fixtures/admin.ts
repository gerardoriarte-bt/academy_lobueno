/** MOCK (V0): entregas de ejemplo para el panel admin. Nada real. TODO(S4): reemplazar por la cola real. */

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
