import type { Respuestas } from "./cuestionario.ts";
import { amplitudE6, calcularNivel, E10, E3, E7, E8, E9, punto, usaCuentaPersonal, type Nivel } from "./score.ts";

/**
 * Lo que ve la persona al terminar la evaluación (docs/nivelacion.md §7). FUNCIONES PURAS: solo miran las
 * respuestas. Reglas del dueño: 2 o 3 fortalezas y 2 o 3 cosas a mejorar, en lenguaje simple y con tú; sin
 * puntajes numéricos, sin la palabra «perfil» y sin juzgar. El perfil de la empresa NO se muestra.
 */

export type Sugerencia = { texto: string; recurso?: { href: string; etiqueta: string } };

export type Resultado = {
  nivel: Nivel;
  /** «Lo bueno de [X] es que [Y].» */
  titular: string;
  /** Qué hace hoy alguien de este nivel (2 o 3 líneas). */
  significado: string[];
  fortalezas: string[];
  mejoras: Sugerencia[];
};

export const MIN_ITEMS = 2;
export const MAX_ITEMS = 3;

export const SEMAFORO_DATOS = { href: "/recursos/semaforo-datos.txt", etiqueta: "Abrir el semáforo de datos" };

export const TITULAR_NIVEL: Record<Nivel, string> = {
  1: "Lo bueno de empezar desde cero es que no tienes vicios que corregir.",
  2: "Lo bueno de ya usar la IA es que solo falta darle método.",
  3: "Lo bueno de dominar lo básico es que ya puedes ir por lo grande.",
};

export const SIGNIFICADO_NIVEL: Record<Nivel, string[]> = {
  1: [
    "Hoy usas la IA poco o la estás probando. Sueles hacerle preguntas sueltas, como a un buscador.",
    "Aquí vas a aprender a pedir bien, con contexto y con ejemplos de tu propio trabajo.",
  ],
  2: [
    "Hoy ya usas la IA en tu trabajo y te sirve para varias tareas.",
    "Lo que sigue es darle más método: instrucciones claras, plantillas que reusas y la costumbre de revisar lo que te entrega.",
  ],
  3: [
    "Hoy usas la IA con frecuencia y con criterio: das contexto, revisas y reusas lo que te funciona.",
    "Lo que sigue es llevarla a tareas más grandes: asistentes propios y trabajos que se hacen casi solos, con tu revisión.",
  ],
};

type Candidata<T> = { cuando: boolean; item: T };

const recorta = <T>(candidatas: Candidata<T>[], relleno: T[]): T[] => {
  const elegidas = candidatas.filter((c) => c.cuando).map((c) => c.item);
  for (const r of relleno) {
    if (elegidas.length >= MIN_ITEMS) break;
    elegidas.push(r);
  }
  return elegidas.slice(0, MAX_ITEMS);
};

/** Fortalezas, en orden de prioridad: uso, profundidad, criterio, datos, reglas, amplitud y tiempo. */
export function calcularFortalezas(r: Partial<Respuestas>): string[] {
  const e3 = punto(E3, r.E3);
  const e7 = punto(E7, r.E7);
  const e8 = punto(E8, r.E8);
  const e9 = punto(E9, r.E9);
  const e10 = punto(E10, r.E10);
  return recorta<string>(
    [
      { cuando: e3 >= 3, item: "Usas la IA casi todas las semanas: ya tienes el hábito." },
      { cuando: e7 >= 3, item: "Ya tienes asistentes o plantillas que reusas, así que no empiezas de cero cada vez." },
      { cuando: e7 === 2, item: "Le das contexto y ejemplos a la IA, y eso hace que te responda mucho mejor." },
      { cuando: e8 >= 2, item: "Verificas en otra fuente los datos importantes antes de usarlos." },
      { cuando: e9 >= 2, item: "Revisas lo que la IA te entrega antes de enviarlo a otra persona." },
      { cuando: e10 >= 2, item: "Cuidas los datos de clientes: sabes que hay información que no se pega en cualquier lado." },
      { cuando: r.E11 === "si", item: "Tienes claro qué información puedes usar con IA y cuál no." },
      { cuando: amplitudE6(r.E6) >= 2, item: "La usas para varias tareas distintas, no solo para una." },
      { cuando: r.E15 === "1h" || r.E15 === "2h-o-mas", item: "Tienes tiempo para aprender cada semana, y eso es lo que más acelera." },
    ],
    [
      "Ya diste el primer paso: contestar con honestidad dónde estás hoy.",
      "Quieres aprender con tu propio trabajo, y eso hace que lo aprendido se te quede.",
    ],
  );
}

/** Cosas a mejorar, en orden de prioridad: datos, cuenta, criterio, uso, profundidad, amplitud y tiempo. */
export function calcularMejoras(r: Partial<Respuestas>): Sugerencia[] {
  const e3 = punto(E3, r.E3);
  const e7 = punto(E7, r.E7);
  const e8 = punto(E8, r.E8);
  const e9 = punto(E9, r.E9);
  const e10 = punto(E10, r.E10);
  return recorta<Sugerencia>(
    [
      {
        cuando: e10 <= 1 || r.E11 === "no",
        item: {
          texto: "Antes de pegar información de clientes, revisa el semáforo de datos: te dice qué sí y qué no.",
          recurso: SEMAFORO_DATOS,
        },
      },
      {
        cuando: r.E11 === "mas-o-menos" && e10 > 1,
        item: { texto: "Afianza qué información puedes usar con IA: el semáforo de datos lo resume en una página.", recurso: SEMAFORO_DATOS },
      },
      { cuando: usaCuentaPersonal(r.E4), item: { texto: "Para el trabajo, usa la cuenta de la empresa en lugar de una personal: así cuidas la información." } },
      { cuando: e8 <= 1 || e9 <= 1, item: { texto: "Verifica en otra fuente los datos importantes antes de usar una respuesta de la IA." } },
      { cuando: e3 < 3, item: { texto: "Úsala más seguido: con unos días a la semana se vuelve un hábito." } },
      { cuando: e7 <= 1, item: { texto: "Dale contexto y ejemplos de tu trabajo: es lo que más mejora sus respuestas." } },
      { cuando: e7 === 2, item: { texto: "Arma un asistente o una plantilla propia para no empezar de cero cada vez." } },
      { cuando: amplitudE6(r.E6) <= 1, item: { texto: "Pruébala en más tareas: resumir documentos, buscar ideas o ordenar información." } },
      { cuando: r.E15 === "nada" || r.E15 === "30min", item: { texto: "Aparta un rato fijo cada semana para aprender; aunque sea corto, sirve." } },
    ],
    [
      { texto: "Haz los retos en orden: cada uno se apoya en el anterior." },
      { texto: "Guarda lo que te funcione como plantilla para reusarlo la próxima vez." },
    ],
  );
}

export function calcularResultado(r: Partial<Respuestas>): Resultado {
  const { nivel } = calcularNivel(r);
  return {
    nivel,
    titular: TITULAR_NIVEL[nivel],
    significado: SIGNIFICADO_NIVEL[nivel],
    fortalezas: calcularFortalezas(r),
    mejoras: calcularMejoras(r),
  };
}
