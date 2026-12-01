/**
 * Rutas que se abren al terminar el tronco común, para mostrarlas en el inicio.
 * TODO(S2b): leer de `content/rutas.yml` (D12) y contar los retos publicados de cada ruta.
 */
export type RutaPreview = {
  id: string;
  titulo: string;
  promesa: string;
  ejemplos: string[];
  retos: number;
  niveles: string;
};

export const RUTAS_PREVIEW: RutaPreview[] = [
  {
    id: "agentes",
    titulo: "Arquitectura de agentes",
    promesa: "Delega trabajo en asistentes que leen, deciden y te dejan todo listo para revisar.",
    ejemplos: ["Un agente que responde solicitudes de tu área", "Un equipo de agentes con control humano"],
    retos: 6,
    niveles: "Nivel 2 a 3",
  },
  {
    id: "creativa",
    titulo: "Producción creativa",
    promesa: "Piezas de marca, animaciones y video, de la idea al archivo final.",
    ejemplos: ["Tu manual de marca convertido en un sitio web", "Un video editado y subtitulado con IA"],
    retos: 4,
    niveles: "Nivel 3",
  },
  {
    id: "gestion-proyectos",
    titulo: "Proyectos con IA",
    promesa: "Seguimiento, estimación y alertas de riesgo sin perseguir a nadie por correo.",
    ejemplos: ["Un tracker que la IA entiende", "Un radar semanal de tu portafolio"],
    retos: 3,
    niveles: "Nivel 2 a 3",
  },
];
