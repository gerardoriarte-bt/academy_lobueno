# Retos · modelo de contenido

Un reto es una práctica de 30 a 60 minutos que termina en **algo que funciona** y que la
persona puede usar en su trabajo. Se escribe en MDX dentro de `content/retos/` y se valida
en build (invariante I8).

## 1. Taxonomía: cuatro ejes

| Eje | Responde | Valores v1 |
|---|---|---|
| `categoria` | ¿Qué habilidad entrena? | `prompts-criterio` · `asistentes` · `automatizacion` · `documentos-analisis` · `contenido-creatividad` |
| `nivel` | ¿Qué tan difícil es? | `1` Inicial · `2` Intermedio · `3` Avanzado |
| `areas` | ¿Para quién es? | `todas` o una lista de: `marketing` · `pm` · `comunicaciones` · `creativos` · `legal` · `arquitectura` |
| `recorrido` | ¿En qué camino está y en qué orden? | `tronco-comun` o `area`, más `orden` dentro del recorrido |

Los valores válidos viven en `lib/content/taxonomia.ts`, que es la única fuente: el schema
Zod y los filtros del catálogo leen de ahí. Agregar una categoría = editar ese archivo.

### Niveles

| Nivel | La persona… | Ejemplo |
|---|---|---|
| 1 · Inicial | Sigue instrucciones exactas; no necesita entender cómo funciona por dentro | Escribir un buen prompt; un bot con plantilla |
| 2 · Intermedio | Adapta una plantilla a su caso y resuelve errores comunes | Automatizar un mail con un formulario |
| 3 · Avanzado | Arma algo nuevo combinando piezas y evalúa si funciona bien | Un flujo que clasifica y responde pedidos reales |

### Recorridos y desbloqueo

1. **Tronco común** (4 retos, para todas las áreas): se abren de a uno, en orden.
2. **Ramas por área** (2 a 3 retos por área): se abren al terminar el tronco común.
3. El **catálogo** muestra todo, filtrable por categoría, nivel y área; lo bloqueado se ve
   con candado y dice qué falta para abrirlo.
4. El superadmin puede desbloquear manualmente (queda registrado).

## 2. Herramientas que usan los retos

Los retos se diseñan con lo que el grupo tiene de verdad:

- **Gemini** (licencia corporativa, sin API) → retos de prompts, criterio y documentos.
- **n8n** en el servidor de Ger, con una credencial de **OpenRouter** con tope de gasto que
  administra Ger → retos de asistentes y automatización.

Reglas:
- Ningún reto le pide a la persona que pague o cree API keys.
- **Instalar:** prohibido en nivel 1 y 2. Desde el nivel 3 se permite (D10), siempre con Claude Code,
  sin permisos de administrador y explicando cada comando; nadie instala en el computador de otro.
  Los repositorios que recomienda un reto ya los aprobó Ger (D11).
- Cuando se pueda, el reto enseña el **patrón** y no la marca ("un asistente que responde
  con un documento"), para que sirva con cualquier modelo.

## 3. Estructura del archivo

Nombre: `content/retos/<recorrido>-<orden>-<slug>.mdx` → `tronco-comun-02-tu-primer-bot.mdx`

### Frontmatter (todos los campos se validan)

```yaml
---
id: tu-primer-bot              # estable, nunca cambia
titulo: Tu primer bot
resumen: Un chat en n8n que responde con información de Buentipo.
para_que_sirve: Dejar de contestar a mano siempre las mismas preguntas.
categoria: asistentes
nivel: 1
areas: [todas]
recorrido: tronco-comun
orden: 2
duracion_min: 45
herramientas: [n8n]
version: 1
antes_de_empezar:
  - Tengo usuario y contraseña de n8n
  - Tengo a mano un texto de referencia (una política, un brief, un reglamento)
  - Reservé 45 minutos sin interrupciones
entrega:
  instruccion: Sube una captura con las tres respuestas del paso 5.
  tipo: imagen               # imagen | link | texto
recursos:                    # documentación de apoyo del reto completo
  - titulo: Plantilla del bot (n8n)
    tipo: plantilla
    url: /recursos/plantillas/r2-bot.json
  - titulo: Documento de muestra para el bot
    tipo: documento
    url: /recursos/muestras/politica-vacaciones-ejemplo.pdf
  - titulo: Qué es un System Message
    tipo: guia
    url: https://...
    idioma: en
    duracion_min: 5
---
```

### Cuerpo MDX

```mdx
<Paso id="duplicar-plantilla" titulo="Duplica la plantilla">
  Entra a n8n con tu usuario, busca el workflow «R2 · Plantilla bot» y toca «Duplicate».
  Cámbiale el nombre a R2-tuárea-tunombre (por ejemplo, R2-legal-maria).

  <Media src="/media/r2/duplicar.mp4" descripcion="Cursor que abre el menú del workflow y elige Duplicate" />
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
- `recursos[].url` es una URL válida o una ruta existente en `public/recursos/`.
- `antes_de_empezar` tiene entre 1 y 4 ítems.

## 4. Documentación de apoyo: tres capas

| Capa | Dónde aparece | Para qué |
|---|---|---|
| **Del reto** | Bloque "Materiales" arriba y "Para aprender más" al final | Plantillas descargables, documentos de muestra, guías de contexto |
| **Del paso** | Dentro del paso, con `<Recurso>` | La ayuda justo donde la persona la necesita |
| **Glosario** | Términos subrayados en cualquier texto | Explicar jerga en una línea sin salir del reto |

Tipos de recurso: `guia` · `video` · `plantilla` · `documento` · `herramienta` · `externo`.
Si el recurso está en inglés, se marca `idioma: en` y la interfaz lo muestra.

## 5. Cómo se escribe un buen reto

1. **Un paso = una acción.** Si un paso tiene "y después", son dos pasos.
2. Imperativo con tú: "Abre", "Copia", "Toca".
3. Los botones de otras herramientas se nombran exactos y entre «».
4. **Video en cada paso clave**: mp4 o webm en loop, sin audio, máximo 15 segundos y 2 MB,
   con descripción en texto. (Pesan mucho menos que un GIF.)
5. "Deberías ver" en todos los pasos: es el punto de control de alguien no técnico.
6. "Si algo falla" con los 3 errores **reales** que aparecieron al probarlo.
7. Entrega concreta y chica: una captura, un link o un texto corto.
8. **Cero documentos confidenciales.** Los retos usan `content/recursos/muestras/`.
9. Antes de publicar, **una persona no técnica lo hace completo** y se mide el tiempo real.
   Si se pasa más de 50% del estimado, se corta o se divide.

### Checklist de publicación

- [ ] `pnpm content:check` en verde
- [ ] Probado por una persona no técnica, con tiempo real anotado
- [ ] Todos los videos tienen descripción
- [ ] Ningún término técnico sin glosario
- [ ] Ningún dato confidencial en textos, capturas ni muestras

## 6. Retos iniciales (tronco común)

| Orden | Reto | Categoría | Nivel | Duración | Herramienta | Estado |
|---|---|---|---|---|---|---|
| 1 | Prompts que sirven | `prompts-criterio` | 1 | 30 min | Gemini | Por escribir |
| 2 | Tu primer bot | `asistentes` | 1 | 45 min | n8n | Piloto definido |
| 3 | Automatiza un mail | `automatizacion` | 2 | 60 min | n8n | Por escribir |
| 4 | Resume documentos | `documentos-analisis` | 2 | 45 min | Gemini o n8n | Por escribir |

## 7. Cambios a un reto publicado

- Corregir texto: libre.
- Agregar un paso: id nuevo. El progreso de quien ya pasó por ahí no se rompe.
- Quitar un paso: se marca `retirado`, no se borra, para no romper el historial.
- Cambio grande (otro resultado, otra herramienta): reto nuevo con id nuevo.
- Todo cambio sube `version`; los eventos guardan la versión con la que se hizo el reto.
