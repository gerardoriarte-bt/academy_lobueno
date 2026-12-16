# Retos y atajos · modelo de contenido

La Academia tiene dos tipos de contenido:

| Tipo | Qué es | Duración | ¿Bloquea? | Dónde vive |
|---|---|---|---|---|
| **Reto** | Construir algo propio que la persona aplica en su trabajo: una skill, un cuaderno, un agente | 30 a 60 min | Sí, sigue el orden de su recorrido | `content/retos/` |
| **Atajo** | Usar algo que **ya viene hecho** en las herramientas (Gmail, Meet, Sheets) | 10 a 15 min | No: siempre abierto | `content/atajos/` |

Los dos se escriben en MDX y se validan en build (invariante I8).

## 0. Lo nativo primero (regla de oro del contenido)

Las plataformas suman funciones de IA todos los meses. Antes de escribir cualquier reto:

1. **¿Workspace ya lo hace solo?** → es un **atajo**, no un reto.
2. **¿Se arma sin código con skills de Workspace, NotebookLM o Workspace Studio?** → reto de nivel 1 o 2.
3. **¿Solo se puede con n8n** (WhatsApp, APIs externas, datos públicos, sistemas de clientes)? → reto de nivel 3.

Además:
- **Verificar en la cuenta** (Enterprise) que la función está activa, en español y sin un
  paso de aprobación que la bloquee, antes de escribir. Anotar la fecha en `verificado`.
- **Revisión trimestral**: repasar los retos y atajos publicados contra las novedades de
  Workspace (workspaceupdates.googleblog.com). Si algo que enseñamos a construir ya viene
  nativo, el reto pasa a atajo o se retira.

## 1. Taxonomía: cuatro ejes

| Eje | Responde | Valores v1 |
|---|---|---|
| `categoria` | ¿Qué habilidad entrena? | `prompts-criterio` · `asistentes` · `automatizacion` · `documentos-analisis` · `contenido-creatividad` |
| `nivel` | ¿Qué tan difícil es? | `1` Inicial · `2` Intermedio · `3` Avanzado |
| `areas` | ¿Para quién es? | `todas` o una lista de: `marketing` · `pm` · `comunicaciones` · `creativos` · `legal` |
| `recorrido` | ¿En qué camino está y en qué orden? | `tronco-comun` · `ruta` (D12; profundización pasó a ser la ruta `agentes`), más `ruta: <id de content/rutas.yml>` y `orden` dentro del recorrido (solo retos) |

Los valores válidos viven en `lib/content/taxonomia.ts`, que es la única fuente: el schema
Zod y los filtros del catálogo leen de ahí. Agregar una categoría = editar ese archivo.

### Niveles

| Nivel | La persona… | Ejemplo |
|---|---|---|
| 1 · Inicial | Sigue instrucciones exactas; no necesita entender cómo funciona por dentro | Una plantilla de prompt, un cuaderno de NotebookLM, una skill de Workspace |
| 2 · Intermedio | Conecta piezas de Workspace y resuelve errores comunes | Un agente en Workspace Studio que usa una skill |
| 3 · Avanzado | Integra herramientas externas y evalúa si funciona bien | Un flujo en n8n conectado a WhatsApp o a datos públicos |

### Recorridos y desbloqueo

1. **Tronco común** (nivel 1, 3 retos, obligatorio): se abren de a uno, en orden.
2. Al terminar el tronco se abren **en paralelo** (propuesta pendiente de confirmar):
   - **Profundización** (nivel 2 y 3, opcional, para todas las áreas).
   - **Rama de su área** (2 a 3 retos).
3. Los **atajos** están siempre abiertos y no cuentan para el desbloqueo.
4. El **catálogo** muestra todo, filtrable por categoría, nivel y área; lo bloqueado se ve
   con candado y dice qué falta para abrirlo.
5. El superadmin puede desbloquear manualmente (queda registrado).

## 2. Herramientas que usan los retos

Los retos se diseñan con lo que el grupo tiene de verdad:

- **Google Workspace Enterprise** (incluido en el plan, sin API):
  - **Gemini**, **skills de Workspace** y **NotebookLM** → nivel 1.
  - **Workspace Studio** (agentes sin código que usan skills, Gmail, Forms, Sheets, Chat,
    Drive, Calendar y Tasks) → nivel 2. Límite típico: 400 ejecuciones de flujos por persona
    por mes; los retos no deberían acercarse.
  - Gemini dentro de Gmail, Meet, Docs y Sheets → **atajos**.
- **n8n** en el servidor de Ger, con una credencial de **OpenRouter** con tope de gasto que
  administra Ger → **solo nivel 3**, para lo que Workspace no alcanza. Con OpenRouter, el
  mismo flujo puede usar Gemini, Claude o GPT eligiendo el modelo.
- **Claude Code** (subagentes) y **agentes de workspace de ChatGPT** → caminos alternativos
  del nivel 3 para quien tenga acceso. No se usa OpenAI Agent Builder: se da de baja el
  30 de noviembre de 2026.

**Gems → skills (entrega 2026-12-02c).** Google reemplaza los Gems por skills: en Workspace Studio
ya no se puede agregar «Ask a Gem» a flujos nuevos y, no antes del 1-mar-2027, los Gems dejan de
funcionar en cuentas de empresa. Se enseñan las **skills de Workspace** (se crean en Workspace Studio,
se llaman con @ en el panel de Gemini de Gmail, Docs, Slides y Drive, y en el paso «Ask Gemini» de
los flujos), no las de la app de Gemini, que no se sincronizan. Donde la IA tiene que leer hojas que
cambian, se usa **NotebookLM** con la hoja de Drive como fuente sincronizada (las skills todavía no
funcionan en Sheets). La herramienta `gems` ya no se usa en `herramientas`.

El orden y la ubicación de cada reto por nivel y área están en `docs/mapa-de-retos.md`.

Antes de publicar un reto, confirmar en la consola de admin de Workspace que la herramienta
que usa está activa para todo el equipo.

Reglas:
- Ningún reto le pide a la persona que pague, cree API keys o instale nada.
- Cuando se pueda, el reto enseña el **patrón** y no la marca ("un asistente que responde
  con un documento"), para que sirva con cualquier modelo.

## 3. Estructura de un reto

Toda página de reto tiene estas partes, en este orden:

| # | Parte | De dónde sale | Para qué |
|---|---|---|---|
| 1 | **Qué vas a construir y cómo lo aplicas** | `resumen`, `para_que_sirve`, `idea_clave`, `aplicaciones` | La persona entiende qué gana antes de empezar. `idea_clave` se muestra en el recuadro «La idea detrás», debajo del título y antes de los pasos (150 a 700 caracteres; el concepto y por qué funciona, no los pasos; sin `[[glosario]]` por ahora). Los ejemplos de su área (según la nivelación) van primero |
| 2 | **Antes de empezar** | `antes_de_empezar` | Requerimientos con check: accesos, reto previo, tarea o documentos elegidos |
| 3 | **Materiales** | `materiales` | Lo que tiene que tener a mano o descargar, y para qué lo va a usar |
| 4 | **Pasos** | `<Paso>` con `<DeberiasVer>` y, donde suele fallar, `<Ojo>` | Una acción por paso, con el aviso **antes** de que pase el error |
| 5 | **Si algo falla** | `<SiAlgoFalla>` | Resumen de los 3 errores más comunes y cómo salir |
| 6 | **Entrega** | `entrega` | Qué sube y la pregunta de impacto |
| 7 | **Para aprender más / ir más allá** | `para_aprender_mas`, `<ParaIrMasAlla>` | Guías para leer después y una variante opcional |

### Archivo

Nombre: `content/retos/tronco-comun-<orden>-<slug>.mdx` o `content/retos/ruta-<ruta>-<orden>-<slug>.mdx` → `tronco-comun-03-tu-primer-asistente.mdx`, `ruta-agentes-03-tu-primer-bucle-agentico.mdx`

> El ejemplo de abajo (un bot en n8n, nivel 3) ilustra el formato. Los retos reales están en `content/retos/`.

### Frontmatter (todos los campos se validan)

```yaml
---
id: tu-primer-bot              # estable, nunca cambia
tipo: reto                     # reto | atajo
titulo: Tu primer bot
resumen: Un chat en n8n que responde con información de Buentipo.
para_que_sirve: Dejar de contestar a mano siempre las mismas preguntas.
categoria: asistentes
nivel: 3
areas: [todas]
recorrido: ruta
ruta: agentes
orden: 3
duracion_min: 45
herramientas: [n8n]
version: 1
verificado: 2026-11-30         # fecha en que se probó en la cuenta real
aplicaciones:                  # 1 a 3 por área; si areas es [todas], cubrir todas las áreas
  - area: marketing
    ejemplo: Responder preguntas frecuentes de clientes sobre una campaña.
  - area: legal
    ejemplo: Contestar consultas internas sobre un procedimiento público.
antes_de_empezar:
  - Tengo usuario y contraseña de n8n
  - Tengo a mano un texto de referencia (una política, un brief, un reglamento)
  - Reservé 45 minutos sin interrupciones
entrega:
  instruccion: Sube una captura con las tres respuestas del paso 5.
  tipo: imagen               # imagen | link | texto
  pregunta:                  # opcional: un dato para medir impacto
    texto: ¿Cuántos minutos por semana te ahorraría?
    tipo: numero             # numero | texto
materiales:                    # lo que hay que tener a mano para HACER el reto
  - titulo: Plantilla del bot (n8n)
    tipo: plantilla
    url: /recursos/plantillas/bot-n8n.json
    para_que: La importas en el paso 1.
para_aprender_mas:             # guías para leer, no imprescindibles
  - titulo: Qué es un System Message
    tipo: guia
    url: https://...
    idioma: en                 # solo si NO hay versión oficial en español
    duracion_min: 5
    requiere_codigo: false     # true si para seguirla hay que programar o usar una clave de API
---
```

### Cuerpo MDX

```mdx
<Paso id="duplicar-plantilla" titulo="Duplica la plantilla">
  Entra a n8n con tu usuario, busca el workflow «R2 · Plantilla bot» y toca «Duplicate».
  Cámbiale el nombre a R2-tuárea-tunombre (por ejemplo, R2-legal-maria).

  <Media src="/media/r2/duplicar.mp4" descripcion="Cursor que abre el menú del workflow y elige Duplicate" />
  <Ojo>Duplica la plantilla antes de tocarla: si editas la original, se la cambias a todos.</Ojo>
  <DeberiasVer>Tu copia en la lista de workflows, con tu nombre.</DeberiasVer>
  <Recurso titulo="Cómo se ve la lista de workflows" tipo="guia" url="..." />
</Paso>

<SiAlgoFalla>
  - **El chat no responde:** revisa que las tres cajas estén unidas con líneas.
  - **Error de credencial:** no la cambies; avísale a Ger.
  - **El bot inventa respuestas:** vuelve al paso 3 y agrega «Si no está en el documento, no respondas».
</SiAlgoFalla>

<ParaIrMasAlla>
  Conecta el bot a un Google Doc en vez de pegar el texto.
</ParaIrMasAlla>
```

Reglas del schema:
- Cada `<Paso>` tiene un `id` único dentro del reto y **nunca se reutiliza** (invariante I6).
- Cada `<Paso>` tiene exactamente un `<DeberiasVer>`.
- Cada `<Paso>` tiene como máximo un `<Ojo>`, ubicado antes del `<DeberiasVer>`.
- `aplicaciones`: entre 3 y 18 ítems, como máximo 3 por área; cada `area` es un valor de la
  taxonomía. Si `areas` es `[todas]`, tiene que haber al menos un ejemplo por área.
- `requiere_codigo` es opcional (por defecto `false`). Un reto de nivel 1 o 2 no puede tener
  ningún material ni lectura con `requiere_codigo: true`.
- `materiales[].url` y `para_aprender_mas[].url` son URLs válidas o rutas existentes en
  `public/recursos/`. Cada material tiene `para_que`. `materiales` puede estar vacío.
- `antes_de_empezar` tiene entre 1 y 4 ítems.
- `verificado` es una fecha (AAAA-MM-DD) o `pendiente`. Un contenido `pendiente` no se publica,
  y uno con fecha de hace más de 120 días hace que `content:check` avise.

### Caminos (retos con varias herramientas)

Un reto puede enseñar el mismo concepto con distintas herramientas (obligatorio en nivel 2 y 3 con `google` y `claude`; opcional en nivel 1, y si los tiene, también esos dos). Cada opción es
un **camino**:

```yaml
caminos:
  - id: n8n                 # google · n8n · claude · chatgpt
    titulo: Con n8n (Gemini, Claude o GPT)
    requisitos: [Usuario en el n8n de la Academia]
```

```mdx
<Paso id="paso-comun">…</Paso>          {/* lo ven todos */}
<Camino id="n8n">
  <Paso id="n-algo">…</Paso>            {/* solo quien eligió n8n */}
</Camino>
<Paso id="otro-paso-comun">…</Paso>
```

Reglas:
- Los pasos **comunes** son el concepto (diseñar, probar, comparar). Los pasos **de camino**
  son solo la construcción en esa herramienta: 1 a 3 por camino.
- Cada `id` de `caminos` tiene exactamente un bloque `<Camino>` con al menos un paso, y al revés.
- Los `id` de paso son únicos en todo el archivo, incluidos los de todos los caminos (I6).
- La persona elige el camino al empezar; puede cambiarlo, y el progreso de los pasos comunes
  se conserva.
- La entrega es la misma para todos los caminos.

### Atajos

Mismo formato, con estas diferencias: `tipo: atajo`, sin `recorrido`, `orden`, `nivel`,
`entrega` ni `materiales` obligatorios; `aplicaciones` opcional; entre 2 y 4 pasos; `duracion_min` hasta 15. Al final, un botón "Lo probé" que
registra el evento `atajo_probado`.

## 4. Documentación de apoyo: cuatro capas

| Capa | Dónde aparece | Para qué |
|---|---|---|
| **Materiales** | Arriba, antes de los pasos (`materiales`) | Lo imprescindible para hacer el reto: plantillas, semáforo, archivos para importar |
| **Del paso** | Dentro del paso, con `<Recurso>` | La ayuda justo donde la persona la necesita |
| **Para aprender más** | Al final (`para_aprender_mas`) | Guías y documentación oficial para leer después |
| **Glosario** | Términos subrayados en cualquier texto | Explicar jerga en una línea sin salir del reto |

Tipos de recurso: `guia` · `video` · `plantilla` · `documento` · `herramienta` · `externo`.

Reglas para la documentación oficial (Google, Claude, OpenAI, n8n):
- **El español primero.** Si existe la versión oficial en español, se usa esa. Solo si no
  existe se usa la versión en inglés, marcada con `idioma: en`.
- **Avisar cuando hay código.** Si para seguir la guía hay que programar o usar una clave de
  API, se marca `requiere_codigo: true` y la interfaz lo muestra. En nivel 1 y 2 no van guías
  con código; en nivel 3 pueden ir como lectura opcional.
- **Antes de enlazar, abrir la página** y confirmar que es para el nivel del reto: un inicio
  rápido de API no sirve como guía de un reto sin código.

## 5. Cómo se escribe un buen reto

1. **Un paso = una acción.** Si un paso tiene "y después", son dos pasos.
1.b **Se enseña una vez** (dueño, 2026-12-16). Una acción se explica como paso solo la primera vez que
   aparece en el recorrido. Después pasa a `antes_de_empezar` como requisito con check («Tengo Gemini abierto
   con mi cuenta de trabajo») o queda en media línea dentro de un paso con contenido. Ejemplo: «Abre Gemini
   con tu cuenta de trabajo» es paso en «La IA predice, no sabe» y requisito en «Prompts que sirven».
1.c **Menos ayuda a medida que sube el nivel** (efecto inverso de la experticia: la guía detallada ayuda al
   que empieza y estorba al que ya sabe).

   | Nivel | Un paso es… | Ayuda |
   |---|---|---|
   | 1 | Una acción nueva, con los botones exactos | «Deberías ver» y «Ojo» completos |
   | 2 | Una decisión o una configuración, no un clic | «Deberías ver» describe el resultado; «Ojo» solo para fallos que aparecieron al probar |
   | 3 | Un objetivo con su criterio de éxito | El cómo va como pista; la persona resuelve la navegación |

   `content:check` avisa (no frena) cuando un reto de nivel 2 o 3 tiene un paso cuyo título empieza con
   «Abre», «Entra», «Ingresa» o «Inicia sesión».
2. Imperativo con tú: "Abre", "Copia", "Toca".
3. Los botones de otras herramientas se nombran exactos y entre «».
4. **Video en cada paso clave**: mp4 o webm en loop, sin audio, máximo 15 segundos y 2 MB,
   con descripción en texto. (Pesan mucho menos que un GIF.)
5. "Deberías ver" en todos los pasos: es el punto de control de alguien no técnico.
6. **Prevé los fallos donde ocurren.** Un `<Ojo>` en el paso donde la gente suele equivocarse
   (no guardar, subir mal un archivo, usar la variable equivocada). "Si algo falla", al final,
   resume los 3 errores **reales** que aparecieron al probarlo.
6.b **Aplicación concreta.** Los ejemplos de `aplicaciones` son tareas reales de cada área,
   no categorías ("Pasar notas de reunión a un acta con tareas", no "Gestión de proyectos").
7. Entrega concreta y chica: una captura, un link o un texto corto.
8. **Material real, con semáforo.** Cada persona construye con documentos y tareas de su propio
   trabajo, revisados con el semáforo de datos (`public/recursos/semaforo-datos.txt`). Los retos
   dan ideas por área para elegir, nunca un documento de práctica inventado.
9. Antes de publicar, **una persona no técnica lo hace completo** y se mide el tiempo real.
   Si se pasa más de 50% del estimado, se corta o se divide.

### Checklist de publicación

- [ ] `pnpm content:check` en verde
- [ ] Probado por una persona no técnica, con tiempo real anotado
- [ ] Todos los videos tienen descripción
- [ ] Ningún término técnico sin glosario
- [ ] Ningún dato confidencial en textos, capturas ni muestras
- [ ] Verificado en la cuenta Enterprise: función activa y en español
- [ ] Pasó la regla "lo nativo primero" (no es algo que Workspace ya hace solo)
- [ ] Guías oficiales en español cuando existen, y marcadas si requieren código

## 6. Retos iniciales (tronco común)

Secuencia: pedir bien → consultar tus documentos con criterio → delegar una tarea en un
asistente. Cada persona termina el tronco con tres cosas que sigue usando: su plantilla de
prompt, su cuaderno de consulta y su primer asistente. El reto 3 reutiliza la plantilla del
reto 1 y la prueba de "¿inventa o admite que no sabe?" del reto 2.

| Orden | Reto | Categoría | Nivel | Duración | Herramienta | Se queda con |
|---|---|---|---|---|---|---|
| 1 | Prompts que sirven | `prompts-criterio` | 1 | 30 min | Gemini | Su plantilla de prompt |
| 2 | Tu cuaderno de consulta | `documentos-analisis` | 1 | 40 min | NotebookLM | Un cuaderno con sus documentos |
| 3 | Tu primer asistente | `asistentes` | 1 | 45 min | Gem en Gemini | Un asistente para una tarea semanal |

Estado de los tres: escritos; falta grabar videos y probarlos con una persona no técnica.

Como cada persona usa su propio material, el "Deberías ver" describe el **tipo** de resultado
y no un dato exacto. La revisión de la entrega pesa más que en un reto con respuesta única.

## 6.b Profundización (nivel 2)

| Orden | Reto | Categoría | Nivel | Duración | Herramienta | Se queda con |
|---|---|---|---|---|---|---|
| 1 | Tu primer agente | `automatizacion` | 2 | 60 min | Workspace Studio + skill + Forms + Sheets | Un agente que recibe, revisa, registra y responde las solicitudes de su área |

Estado: escrito; falta verificar en la cuenta los nombres en español de inicios y pasos,
grabar videos y probarlo.

Descartados por "lo nativo primero": asistente de correo con n8n (Gmail ya trae AI Inbox,
resúmenes y Help me write) y actas automáticas (Meet ya trae notas con tareas y pasos
siguientes). Pasan a atajos.

## 6.b.1 Ruta "Arquitectura de agentes" (nivel 3, opcional)

Se abre al terminar "Tu primer agente". Preparación previa: `docs/preparar-ruta-agentes.md`.

| Orden | Reto | Concepto | Caminos |
|---|---|---|---|
| 2 | Cadena de especialistas | Flujo contra agente, encadenar y **pasar el contexto justo** | Google · n8n |
| 3 | Tu primer bucle agéntico | Pensar, actuar y observar en ciclo; **condición de parada** | n8n · Claude · ChatGPT |
| 4 | Un agente que delega | **Invocar subagentes** y pasarles un encargo | n8n · Claude |
| 5 | Equipo con control | **Orquestación multiagente**: evaluador y optimizador, humano en el ciclo | n8n · Claude · ChatGPT |
| 6 | Diseña tu sistema de agentes | Arquitectura completa, de punta a punta | Google · n8n · Claude · ChatGPT |

Plantillas de apoyo: `contrato-de-contexto.txt`, `ficha-de-subagente.txt` y
`diseno-sistema-agentes.txt` en `public/recursos/plantillas/`.

## 6.c Atajos iniciales (a verificar en la cuenta)

| Atajo | Herramienta | Qué enseña |
|---|---|---|
| Tu bandeja con IA | Gmail | Resúmenes de hilos, AI Inbox y "Help me write" |
| Actas sin escribir | Meet | "Take notes for me", tareas a Google Tasks y correo de seguimiento |
| Columnas que se llenan solas | Sheets | "Fill with Gemini" y la función AI, verificando las citas por celda |

## 7. Cambios a un reto publicado

- Corregir texto: libre.
- Agregar un paso: id nuevo. El progreso de quien ya pasó por ahí no se rompe.
- Quitar un paso: se marca `retirado`, no se borra, para no romper el historial.
- Cambio grande (otro resultado, otra herramienta): reto nuevo con id nuevo.
- Todo cambio sube `version`; los eventos guardan la versión con la que se hizo el reto.
