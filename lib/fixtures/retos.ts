import type { Reto } from "./tipos";

/**
 * MOCK (V0): retos de ejemplo del tronco común (docs/retos-contenido.md §6).
 * Sin datos confidenciales. El contenido real vive en content/retos/*.mdx (S3).
 * Los términos del glosario se marcan con {{termino}}.
 */

const tuPrimerBot: Reto = {
  id: "tu-primer-bot",
  slug: "tu-primer-bot",
  orden: 2,
  titulo: "Tu primer bot",
  resumen: "Un chat en n8n que responde con información de Buentipo.",
  paraQueSirve: "Dejar de contestar a mano siempre las mismas preguntas.",
  categoria: "asistentes",
  nivel: 1,
  areas: ["todas"],
  recorrido: "tronco-comun",
  duracionMin: 45,
  herramientas: ["n8n"],
  antesDeEmpezar: [
    "Tengo usuario y contraseña de n8n",
    "Tengo a mano un texto de referencia (una política, un brief, un reglamento)",
    "Reservé 45 minutos sin interrupciones",
  ],
  entrega: {
    instruccion: "Sube una captura con las tres respuestas del paso 5.",
    tipo: "imagen",
  },
  recursos: [
    {
      titulo: "Plantilla del bot (n8n)",
      tipo: "plantilla",
      url: "/recursos/plantillas/r2-bot.json",
    },
    {
      titulo: "Documento de muestra para el bot",
      tipo: "documento",
      url: "/recursos/muestras/politica-vacaciones-ejemplo.pdf",
    },
    {
      titulo: "Qué es un System Message",
      tipo: "guia",
      url: "https://example.com/system-message",
      idioma: "en",
      duracionMin: 5,
    },
  ],
  pasos: [
    {
      id: "duplicar-plantilla",
      titulo: "Duplica la plantilla",
      texto: [
        "Entra a n8n con tu usuario, busca el {{workflow}} «R2 · Plantilla bot» y toca «Duplicate».",
        "Cámbiale el nombre a R2-tuárea-tunombre (por ejemplo, R2-legal-maria).",
      ],
      videoDescripcion:
        "Cursor que abre el menú del workflow y elige Duplicate.",
      deberiasVer: "Tu copia en la lista de workflows, con tu nombre.",
      recursos: [
        {
          titulo: "Cómo se ve la lista de workflows",
          tipo: "guia",
          url: "https://example.com/lista-workflows",
        },
      ],
    },
    {
      id: "abrir-chat",
      titulo: "Abre el chat de tu bot",
      texto: [
        "Abre tu copia. Verás tres cajas unidas por líneas. Cada caja es un {{nodo}}.",
        "Toca «Open chat» en la parte de abajo de la pantalla.",
      ],
      videoDescripcion: "Cursor que toca el botón Open chat y se abre un panel.",
      deberiasVer:
        "Un panel de chat a la izquierda, con la caja «AI Agent» resaltada.",
    },
    {
      id: "pegar-documento",
      titulo: "Pega tu texto de referencia",
      texto: [
        "Abre la caja que dice «AI Agent». Busca el campo «System Message».",
        "Borra el texto de ejemplo y pega tu documento de referencia. Si no tienes uno, usa el documento de muestra de la parte de arriba.",
      ],
      videoDescripcion:
        "Cursor que abre la caja AI Agent y pega texto en el campo System Message.",
      deberiasVer: "El campo «System Message» con tu texto, sin el ejemplo.",
      recursos: [
        {
          titulo: "Documento de muestra para el bot",
          tipo: "documento",
          url: "/recursos/muestras/politica-vacaciones-ejemplo.pdf",
        },
      ],
    },
    {
      id: "limite-respuestas",
      titulo: "Dile al bot qué no debe hacer",
      texto: [
        "Al final del {{prompt}}, en una línea nueva, escribe: «Si no está en el documento, no respondas».",
        "Toca «Save» arriba a la derecha.",
      ],
      deberiasVer: "El botón «Save» en gris, señal de que se guardó.",
    },
    {
      id: "probar-bot",
      titulo: "Hazle tres preguntas",
      texto: [
        "En el chat, escribe tres preguntas: dos cuya respuesta esté en tu documento y una que no.",
        "Espera la respuesta de cada una antes de escribir la siguiente.",
      ],
      deberiasVer:
        "Dos respuestas con datos de tu documento y una que dice que no tiene esa información.",
    },
    {
      id: "capturar-resultado",
      titulo: "Toma la captura",
      texto: [
        "Deja visibles las tres preguntas y sus respuestas en el chat y toma una captura de pantalla.",
        "Sube la captura en el panel de «Entrega», a la derecha.",
      ],
      deberiasVer: "Una imagen donde se leen las tres preguntas y sus respuestas.",
    },
  ],
  siAlgoFalla: [
    {
      titulo: "El chat no responde",
      texto: "Revisa que las tres cajas estén unidas con líneas.",
    },
    {
      titulo: "Error de credencial",
      texto: "No la cambies; avísale a Ger.",
    },
    {
      titulo: "El bot inventa respuestas",
      texto:
        "Vuelve al paso 4 y agrega «Si no está en el documento, no respondas».",
    },
  ],
  paraIrMasAlla: "Conecta el bot a un Google Doc en vez de pegar el texto.",
};

const promptsQueSirven: Reto = {
  id: "prompts-que-sirven",
  slug: "prompts-que-sirven",
  orden: 1,
  titulo: "Prompts que sirven",
  resumen: "Aprende a pedirle a Gemini algo claro y a revisar lo que te responde.",
  paraQueSirve: "Obtener respuestas útiles a la primera y saber cuándo dudar de ellas.",
  categoria: "prompts-criterio",
  nivel: 1,
  areas: ["todas"],
  recorrido: "tronco-comun",
  duracionMin: 30,
  herramientas: ["Gemini"],
  antesDeEmpezar: [
    "Puedo entrar a Gemini con mi cuenta del trabajo",
    "Tengo una tarea real de esta semana en mente",
  ],
  entrega: {
    instruccion: "Pega el {{prompt}} que mejor te funcionó y una línea de por qué.",
    tipo: "texto",
  },
  recursos: [
    {
      titulo: "Fórmula para pedir bien",
      tipo: "guia",
      url: "https://example.com/formula-prompt",
      duracionMin: 4,
    },
  ],
  pasos: [
    {
      id: "pedido-vago",
      titulo: "Haz un pedido vago",
      texto: [
        "Abre Gemini y escribe un {{prompt}} corto sobre tu tarea, por ejemplo «Ayúdame con un correo».",
      ],
      deberiasVer: "Una respuesta genérica que no se parece a lo que necesitas.",
    },
    {
      id: "agregar-contexto",
      titulo: "Agrega contexto y formato",
      texto: [
        "Repite el pedido con tres datos: quién eres, para quién es y cómo lo quieres (largo, tono).",
      ],
      deberiasVer: "Una respuesta mucho más cercana a lo que buscabas.",
    },
    {
      id: "pedir-fuente",
      titulo: "Pídele que justifique",
      texto: [
        "Escribe «¿En qué te basaste para decir esto?» y lee la respuesta con calma.",
      ],
      deberiasVer: "Una explicación que puedes verificar en otra fuente.",
    },
  ],
  siAlgoFalla: [
    {
      titulo: "Gemini no me deja entrar",
      texto: "Cierra sesión y entra de nuevo con tu cuenta del trabajo. Si sigue, avísale a Ger.",
    },
    {
      titulo: "La respuesta es muy larga",
      texto: "Agrega al final «Responde en máximo 5 líneas».",
    },
    {
      titulo: "Dice cosas que no sé si son ciertas",
      texto: "Pídele la fuente y verifica los datos importantes por tu cuenta.",
    },
  ],
};

const automatizaUnMail: Reto = {
  id: "automatiza-un-mail",
  slug: "automatiza-un-mail",
  orden: 3,
  titulo: "Automatiza un mail",
  resumen: "Un formulario que dispara un correo de respuesta sin que lo escribas tú.",
  paraQueSirve: "Quitarte de encima los correos repetitivos de cada semana.",
  categoria: "automatizacion",
  nivel: 2,
  areas: ["todas"],
  recorrido: "tronco-comun",
  duracionMin: 60,
  herramientas: ["n8n"],
  antesDeEmpezar: [
    "Terminé «Tu primer bot»",
    "Tengo un correo repetitivo que quiero automatizar",
  ],
  entrega: {
    instruccion: "Sube una captura del correo recibido.",
    tipo: "imagen",
  },
  recursos: [],
  pasos: [
    {
      id: "duplicar-plantilla-mail",
      titulo: "Duplica la plantilla del formulario",
      texto: ["Busca el {{workflow}} «R3 · Plantilla mail» y toca «Duplicate»."],
      deberiasVer: "Tu copia en la lista de workflows.",
    },
    {
      id: "editar-correo",
      titulo: "Escribe tu correo",
      texto: ["Abre la caja «Send Email» y cambia el texto por el tuyo."],
      deberiasVer: "El texto de tu correo en la caja.",
    },
    {
      id: "enviar-prueba",
      titulo: "Envíate una prueba",
      texto: ["Llena el formulario con tu correo y toca «Submit»."],
      deberiasVer: "Un correo nuevo en tu bandeja de entrada.",
    },
  ],
  siAlgoFalla: [
    { titulo: "No llega el correo", texto: "Revisa la carpeta de spam y vuelve a probar." },
    { titulo: "Error de credencial", texto: "No la cambies; avísale a Ger." },
    { titulo: "El formulario no abre", texto: "Guarda el workflow y actívalo con el interruptor «Active»." },
  ],
};

const resumeDocumentos: Reto = {
  id: "resume-documentos",
  slug: "resume-documentos",
  orden: 4,
  titulo: "Resume documentos",
  resumen: "Resume un documento largo y comprueba que el resumen es fiel.",
  paraQueSirve: "Leer menos y decidir mejor, sin perderte lo importante.",
  categoria: "documentos-analisis",
  nivel: 2,
  areas: ["todas"],
  recorrido: "tronco-comun",
  duracionMin: 45,
  herramientas: ["Gemini", "n8n"],
  antesDeEmpezar: [
    "Terminé «Automatiza un mail»",
    "Tengo un documento de muestra de más de 5 páginas",
  ],
  entrega: {
    instruccion: "Pega el resumen y una línea de cómo lo verificaste.",
    tipo: "texto",
  },
  recursos: [
    {
      titulo: "Documento de muestra largo",
      tipo: "documento",
      url: "/recursos/muestras/informe-largo-ejemplo.pdf",
    },
  ],
  pasos: [
    {
      id: "subir-documento",
      titulo: "Sube el documento",
      texto: ["Adjunta el documento de muestra en Gemini."],
      deberiasVer: "El nombre del archivo junto a tu mensaje.",
    },
    {
      id: "pedir-resumen",
      titulo: "Pide el resumen",
      texto: ["Escribe un {{prompt}} que pida 5 puntos y la página de cada uno."],
      deberiasVer: "Cinco puntos con su número de página.",
    },
    {
      id: "verificar-resumen",
      titulo: "Verifica los 5 puntos",
      texto: ["Abre el documento y comprueba que cada punto esté en la página que dice."],
      deberiasVer: "Cada punto encontrado en su página.",
    },
  ],
  siAlgoFalla: [
    { titulo: "El archivo no se sube", texto: "Prueba con un PDF de menos de 20 MB." },
    { titulo: "Las páginas no coinciden", texto: "Pídele que cite el párrafo exacto de cada punto." },
    { titulo: "Se corta la respuesta", texto: "Escribe «Continúa» y sigue desde donde quedó." },
  ],
};

/** Ordenados por `orden` dentro del tronco común. */
export const RETOS: Reto[] = [promptsQueSirven, tuPrimerBot, automatizaUnMail, resumeDocumentos];

export function getReto(slug: string): Reto | undefined {
  return RETOS.find((r) => r.slug === slug);
}
