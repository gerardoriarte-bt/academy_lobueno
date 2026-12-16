# Mapa de retos · Academy LoBueno

Cómo se organizan los retos por fase, por rama y por nivel, y dónde va cada reto nuevo. Este documento
manda sobre el orden. El formato de los archivos está en `docs/guia-entrega-contenido.md` y el modelo en
`docs/retos-contenido.md`.

Responsable del mapa: Claude, por pedido del dueño (2026-12-02). El dueño propone retos y Claude los
ubica con las reglas de este documento. **Reorganizado por fases el 2026-12-08.**

---

## 1. Fases, niveles y ramas

El programa tiene **11 fases (0 a 10)**. Cada fase es una competencia con un criterio de salida que se
puede comprobar. El **nivel** (1 a 3) sigue diciendo qué se permite hacer con las herramientas; la
**fase** dice qué se aprende.

| Fase | Competencia | Se pasa cuando… | Nivel típico |
|---|---|---|---|
| 0 | Alfabetización | Explicas por qué la IA inventa y qué datos no se le pasan | 1 |
| 1 | Prompting base | El ahorro de tiempo está medido, no es una sensación | 1 |
| 2 | Contexto y asistentes | Otra persona usa tu asistente sin que le expliques y obtiene resultados consistentes | 1 |
| 3 | Pensamiento de procesos | Tienes una lista priorizada con el ahorro estimado de cada automatización | 1–2 |
| 4 | Automatización sin código | Un flujo tuyo corre con trabajo real sin que lo toques y te avisa cuando falla | 2 |
| 5 | Datos, repositorios y código asistido | Un script tuyo, en un repositorio con README, lo puede correr otra persona | 3 |
| 6 | La IA como componente (herramientas, fuentes, salidas fijas) | Tu base de conocimiento responde con citas y sabes con qué preguntas falla | 2–3 |
| 7 | Pruebas y calidad | Ningún cambio de instrucciones sale sin pasar tu set de prueba | 2–3 |
| 8 | Agentes | Tu agente tiene tasa de éxito medida, un límite y un punto de aprobación humana | 2–3 |
| 9 | Operación, seguridad y datos | Tu sistema tiene dueño, permisos mínimos, plan si falla y ficha escrita | 2 |
| 10 | Estrategia | Una iniciativa tuya tiene caso de negocio con ahorro medido y una decisión de tu líder | 2 |

| Nivel | La persona… | Herramientas típicas | Prohibido |
|---|---|---|---|
| **1 · Inicial** | **Usa** la IA con criterio | Gemini, Gemini Notebook (antes NotebookLM), skills de Workspace, Claude (chat y proyectos) | Instalar cosas, código, conectar sistemas |
| **2 · Intermedio** | **Conecta piezas sin código** | Workspace Studio, fuentes que se sincronizan, conectores de Claude, tareas programadas | Instalar, código, claves de API |
| **3 · Avanzado** | **Construye e integra** | n8n, Claude Code, Gemini CLI, Apps Script, MCP, Vercel | Pagar o crear claves de API la propia persona (lo resuelve Ger una vez para todos) |

**Ramas.** Cuatro, por tipo de trabajo y no por cargo. Una rama cambia el material y la profundidad de la
herramienta; nunca cambia la competencia de la fase ni su criterio de salida.

| Rama | Título en la plataforma | Ruta | Áreas recomendadas | Para quién |
|---|---|---|---|---|
| Crear | Crear · Diseño, contenido y video | `creativa` | creativos, comunicaciones, marketing | Quien produce piezas y contenido |
| Coordinar | Coordinar · Cuentas y proyectos | `gestion-proyectos` | pm | Quien lleva cuentas, proyectos y equipos |
| Analizar | Analizar · Legal, datos y documentos | `analisis` | legal, marketing, pm | Quien revisa documentos y datos para decidir |
| Construir | Construir · Desarrollo y agentes | `agentes` | todas | Quien quiere ir a fondo con código, conectores y agentes |

Los títulos dicen el verbo y para quién (decisión del dueño, 2026-12-16): «Analizar» solo no le decía nada a un
equipo legal. El catálogo muestra los roles de `para_quien` debajo de cada ruta.

### Mapa de roles (para el lanzamiento y la comunicación)

Todas las personas hacen el tronco común y el camino común. La rama cambia según el rol. Es una recomendación:
cualquiera puede hacer cualquier rama.

| Rol | Rama recomendada | Retos destacados |
|---|---|---|
| Abogado/a, asistente legal | Analizar | Tu criterio de revisión · Compara dos versiones de un documento · Un revisor con skill · Revisión de antecedentes con un agente · Confidencialidad y secreto profesional |
| Ejecutivo/a de cuentas | Coordinar (y Analizar) | Un tracker que la IA entiende · Un reporte semanal que se arma solo |
| Project manager, productor/a | Coordinar | Un tracker que la IA entiende · Estimador con tu histórico · Radar de tu portafolio |
| Estratega, analista, medios | Analizar | Un reporte semanal que se arma solo · Trae datos públicos a tu análisis · Un tablero que responde una decisión |
| Diseñador/a, redactor/a, director/a de arte | Crear | Tu brandbook en la web · Piezas de marca con una skill de tono (N) |
| Editor/a audiovisual, motion | Crear | Animaciones de marca con Remotion · Conecta la IA con DaVinci Resolve · Edición de video con IA |
| Comunicaciones, PR, redes | Crear | Un brief que la IA entiende (N) · Piezas hechas con IA sin riesgos (N) |
| Desarrollador/a, QA | Construir | Cadena de especialistas · Tu primer bucle agéntico · Un agente que delega |
| Líderes y dirección | Camino común | Rediseña tu semana con IA · Tu caso de negocio |

(N) = todavía por escribir. Huecos conocidos: legal solo tiene la rama Analizar (la ruta `documentos` está
planeada) y Crear tiene 4 de 9 retos escritos. Desarrollo, estrategia y dirección no tienen área propia en la
nivelación: si el piloto muestra que entran muchas personas de esos roles, sumar la pregunta de rol (pendiente).

**Teoría.** Cada reto trae una `idea_clave` (decisión del dueño, 2026-12-08): de 3 a 5 líneas con el concepto
detrás del reto y por qué funciona, en lenguaje simple. Se muestra al principio del reto, antes de los pasos.
La práctica sigue primero; la idea clave da el porqué justo donde se usa, y el glosario y «Para aprender más»
dan la profundidad.

---

## 2. Estructura en la plataforma (sin cambios de código)

```
TRONCO COMÚN (fases 0–2, obligatorio, en orden, ~4 h 45 min)
  1 La IA predice, no sabe ─ 2 Prompts que sirven ─ 3 Tu biblioteca de prompts
  4 Tu cuaderno de consulta ─ 5 Tu primer asistente ─ 6 Configura tu asistente de IA (no bloquea; Gemini o Claude)
  7 Que otra persona lo use sin ti
        │
        ▼  al terminar el tronco se abren TODAS las rutas a la vez (regla actual, D12)
CAMINO COMÚN (ruta `camino-comun`, fases 3–10, dos retos por fase: construcción y salida)
RAMAS (rutas `creativa`, `gestion-proyectos`, `analisis`, `agentes`, un reto por fase de la 3 a la 10)
ATAJOS (5–15 min, siempre abiertos, no cuentan para desbloquear; uno por fase; sin pantalla todavía)
```

**Decisión del dueño (2026-12-08):** no se toca el desbloqueo. Consecuencias que se aceptan:

- El camino común es una ruta más en la plataforma. Se presenta como obligatorio en el texto, pero la
  plataforma no lo exige.
- Una rama se puede adelantar al camino común. Cada reto de rama lo avisa en `antes_de_empezar`.
- Las rutas tienen hasta 10 retos (antes la regla era de 3 a 6): una por fase, y dos en las fases donde
  ya había retos escritos.

Fases 0 a 2 no tienen retos de rama: la adaptación al rol se da con `aplicaciones` (ejemplos por área).

---

## 3. Catálogo completo

Estado: **V** verificado y publicado · **E** escrito, falta verificar · **N** nuevo, falta escribir.

### Tronco común (fases 0–2)

| Orden | Fase | Papel | Reto | Nivel | Estado |
|---|---|---|---|---|---|
| 1 | 0 | Construcción y salida | La IA predice, no sabe | 1 | E |
| 2 | 1 | Construcción | Prompts que sirven | 1 | V |
| 3 | 1 | Salida | Tu biblioteca de prompts | 1 | V |
| 4 | 2 | Construcción | Tu cuaderno de consulta | 1 | V |
| 5 | 2 | Construcción | Tu primer asistente | 1 | V |
| 6 | 2 | Opcional (`bloquea: false`) | Configura tu asistente de IA (caminos Gemini y Claude, v3) | 1 | V |
| 7 | 2 | Salida | Que otra persona lo use sin ti | 1 | E |

### Camino común (`camino-comun`, fases 3–10)

| Orden | Fase | Papel | Reto | Nivel | Estado |
|---|---|---|---|---|---|
| 1 | 3 | Construcción | Mapea un proceso antes de automatizarlo | 1 | E |
| 2 | 3 | Salida | Tu lista de automatizaciones | 1 | E |
| 3 | 4 | Construcción | Tu primer flujo con IA (antes «Tu primer agente», ruta agentes) | 2 | E |
| 4 | 4 | Salida | Un flujo tuyo que corre solo | 2 | E |
| 5 | 5 | Construcción | Tu primer repositorio | 3 | E |
| 6 | 5 | Salida | Un script que otra persona puede correr | 3 | E |
| 7 | 6 | Construcción | Tu asistente usa herramientas | 2 | E |
| 8 | 6 | Salida | Una base de conocimiento que se actualiza sola | 2 | E |
| 9 | 7 | Construcción | Tu primer set de prueba | 2 | E |
| 10 | 7 | Salida | Ningún cambio sin pasar la prueba | 2 | E |
| 11 | 8 | Construcción | Delega una investigación a un agente | 2 | E |
| 12 | 8 | Salida | Un agente para tu trabajo, con freno | 2 | E |
| 13 | 9 | Construcción | Ataca tu propio asistente | 2 | E |
| 14 | 9 | Salida | La ficha de operación de tu sistema | 2 | E |
| 15 | 10 | Construcción | Rediseña tu semana con IA | 2 | E |
| 16 | 10 | Salida | Tu caso de negocio | 2 | E |

### Rama Crear (`creativa`)

| Orden | Fase | Reto | Nivel | Estado |
|---|---|---|---|---|
| 1 | 3 | Un brief que la IA entiende | 2 | N |
| 2 | 4 | Piezas de marca con una skill de tono | 2 | N |
| 3 | 5 | Tu brandbook en la web | 3 | E |
| 4 | 5 | Animaciones de marca con Remotion | 3 | E |
| 5 | 6 | Conecta la IA con DaVinci Resolve | 3 | E |
| 6 | 7 | Control de calidad de marca | 2 | N |
| 7 | 8 | Edición de video con IA y DaVinci Resolve | 3 | E |
| 8 | 9 | Piezas hechas con IA sin riesgos | 2 | N |
| 9 | 10 | Tu servicio creativo con IA | 2 | N |

### Rama Coordinar (`gestion-proyectos`)

| Orden | Fase | Reto | Nivel | Estado |
|---|---|---|---|---|
| 1 | 3 | Un tracker que la IA entiende | 2 | E |
| 2 | 4 | Actas que se vuelven tareas | 2 | N |
| 3 | 5 | La hoja madre de tus proyectos | 3 | N |
| 4 | 6 | Estimador con tu histórico | 2 | E |
| 5 | 7 | ¿Cuánto acierta tu estimador? | 2 | N |
| 6 | 8 | Radar de tu portafolio | 3 | E |
| 7 | 9 | Datos de clientes en tus flujos | 2 | N |
| 8 | 10 | Rediseña el seguimiento de tu equipo | 2 | N |

### Rama Analizar (`analisis`, ruta nueva)

| Orden | Fase | Reto | Nivel | Estado |
|---|---|---|---|---|
| 1 | 3 | Tu criterio de revisión, por escrito | 2 | E |
| 2 | 4 | Un reporte semanal que se arma solo | 2 | E |
| 3 | 5 | Trae datos públicos a tu análisis | 3 | E |
| 4 | 6 | Compara dos versiones de un documento | 2 | E |
| 5 | 7 | Un revisor con skill que sabe cuánto acierta | 2 | E |
| 6 | 8 | Una revisión de antecedentes con un agente | 3 | E |
| 7 | 9 | Confidencialidad y secreto profesional con IA | 2 | E |
| 8 | 10 | Un tablero que responde una decisión | 2 | E |

### Rama Construir (`agentes`)

| Orden | Fase | Reto | Nivel | Estado |
|---|---|---|---|---|
| 1 | 4 | Cadena de especialistas | 3 | E |
| 2 | 5 | Conecta un servicio que no tiene conector | 3 | N |
| 3 | 6 | Tu propio conector MCP | 3 | N |
| 4 | 7 | Pruebas automáticas para tu agente | 3 | N |
| 5 | 8 | Tu primer bucle agéntico | 3 | E |
| 6 | 8 | Un agente que delega | 3 | E |
| 7 | 9 | Equipo con control | 3 | E |
| 8 | 10 | Diseña tu sistema de agentes | 3 | E |

### Atajos (uno por fase)

Fase 0 Revisa de dónde sacó Gemini una respuesta · 1 Gemini en Docs para pulir un borrador · 2 Resume un
hilo largo en Gmail · 3 Notas y acuerdos de una reunión en Meet · 4 Un flujo a partir de una plantilla ·
5 Gemini en Sheets para entender una hoja · 6 Busca en Drive con lenguaje natural · 7 Compara dos
respuestas antes de elegir · 8 Pídele a Gemini una tarea que se repita · 9 Revisa qué apps tienen acceso a
tu cuenta · 10 Resume tu semana de reuniones.

**Totales:** 56 retos (4 verificados, 13 escritos de antes, 26 escritos el 2026-12-08, 13 por escribir) y
11 atajos. Una persona que hace el tronco, el camino común y una rama dedica unas 25 horas.

---

## 4. Dónde va un reto nuevo (la regla de ubicación)

Para cada idea que llegue, se responden estas preguntas en orden:

1. **¿Workspace o Claude ya lo hacen solos, en 10–15 minutos?** → **Atajo.** No es reto.
2. **¿Qué se lleva la persona al terminar?** Si no hay un resultado concreto que siga usando, se
   reformula hasta que lo haya.
3. **¿Qué fase entrena?** Se ve en la tabla de la sección 1. Un reto entrena una sola fase.
4. **¿Qué nivel?** Se usa la herramienta tal cual → 1; se conectan piezas sin código → 2; se instala,
   se programa o se integra algo externo → 3.
5. **¿Para quién?** Todas las personas → camino común (solo si reemplaza al de construcción o al de
   salida de su fase). Un tipo de trabajo → la rama que corresponde.
6. **¿En qué lugar?** En el orden de su fase dentro de la ruta. Insertar no re-bloquea a nadie (D15).
7. **¿Depende de una sola marca?** Necesita caminos `google` y `claude` desde el nivel 2 (D13).

Cuando el dueño manda una idea, Claude responde con una línea por reto:
**`ruta · fase · orden · nivel · qué se lleva · qué falta para escribirlo`**.

---

## 5. Orden de producción

| Entrega | Qué | Estado |
|---|---|---|
| 2026-12-08 | Estructura (rutas, orden, plan), tronco fases 0–2 y camino común fases 3–4 | Entregada |
| 2026-12-08b | Camino común fases 5–7 | Entregada |
| 2026-12-08c | Camino común fases 8–10 | Entregada |
| 2026-12-08d | Rama Analizar completa | Entregada |
| 2026-12-08e | `idea_clave` en los 43 retos escritos | Entregada |
| 5 | Retos nuevos de Crear, Coordinar y Construir | Pendiente |
| 6 | Atajos (cuando exista su pantalla) | Pendiente |

**Verificación:** un reto escrito queda en «Próximamente» hasta que alguien lo prueba en la cuenta
Enterprise y pone la fecha en `verificado`. Mientras los retos nuevos del tronco común estén pendientes,
el tronco queda trabado para todos: son los primeros que hay que verificar.

---

## 6. Cómo se mantiene `content/plan.yml` (lo que falta escribir)

`content/plan.yml` es la lista viva de ideas, huecos y rutas planeadas. La lee `/admin/plan` (solo
superadmin) y la valida `pnpm content:check`. **No publica nada**.

- Cada idea tiene `id` (el que tendrá como reto), `titulo`, `ruta`, `nivel` (los atajos no llevan), `areas`,
  `estado`, `prioridad` y una `nota` que dice la **fase** y el **papel** (construcción, salida o rama).
- `ruta` acepta un id de `content/rutas.yml`, de `rutas_planeadas` o `atajos`. **No acepta
  `tronco-comun`**: los retos nuevos del tronco se siguen en Admin · Retos.
- Al escribir el reto se usa **el mismo `id`**. `content:check` avisa que «ya existe como reto» (no frena).
  Al pasar a una fecha de verificación, la casilla se marca sola y después se puede quitar la idea.
- **Atajos:** `ruta: atajos`, sin `nivel`, y `/admin/plan` los muestra en una fila propia.
