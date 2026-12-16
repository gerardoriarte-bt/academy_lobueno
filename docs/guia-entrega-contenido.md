# Guía para entregar retos y atajos

Cómo armar y entregar contenido para que entre a la plataforma sin retrabajo. El modelo completo
(por qué cada regla) está en `docs/retos-contenido.md`; esta guía es la parte operativa.

> **Estado:** describe el formato **v2** (atajos, rutas, `categorias`, aplicaciones, materiales,
> `<Ojo>`, caminos, `bloquea`, `verificado`, `requiere_codigo`). Ya lo acepta la plataforma (slice S2b, en revisión del
> checker). Un `<Media>` cuyo mp4 todavía no existe se muestra como texto y `content:check` lo avisa mientras el reto esté
> `verificado: pendiente`; con fecha, es un error. Un archivo de `/recursos/…` que falta avisa en un reto pendiente y falla
> en uno publicado. Las rutas se definen en `content/rutas.yml`; `duracion_min` de 61 a 90 avisa (el tope técnico es 90).

---

## 1. Qué entregar (y qué no)

Un **zip** con las rutas tal cual van en el repo:

```
entrega-AAAA-MM-DD/
  CAMBIOS.md                          ← obligatorio (sección 7)
  content/
    retos/tronco-comun-<orden>-<slug>.mdx       ← o ruta-<ruta>-<orden>-<slug>.mdx
    rutas.yml                         ← solo si creas o cambias una ruta (sección 2.b)
    atajos/<slug>.mdx
    glosario.yml                      ← solo los términos NUEVOS (sección 6)
  public/
    recursos/plantillas/…             ← plantillas, .json de n8n, .txt
    recursos/muestras/…               ← documentos de ejemplo NO confidenciales
    media/<id-del-reto>/…             ← videos mp4/webm de los pasos
```

**No incluyas** `_specs/`, `docs/hilos/`, `docs/ux-ui.md` ni `CLAUDE.md`. Esos archivos cambian
con el desarrollo y una copia vieja pisa trabajo hecho. Si una regla del modelo cambia (un campo
nuevo, una regla de desbloqueo, un componente), **descríbela en `CAMBIOS.md`** y yo la llevo al
spec y a las guías.

---

## 2. Nombres y ids

| Qué | Formato | Ejemplo |
|---|---|---|
| Archivo de reto | `content/retos/<recorrido>-<orden 2 dígitos>-<slug>.mdx` | `tronco-comun-02-tu-cuaderno-de-consulta.mdx` |
| Archivo de reto de una ruta (nivel 3) | `content/retos/ruta-<ruta>-<orden 2 dígitos>-<slug>.mdx` | `ruta-creativa-01-tu-brandbook-en-la-web.mdx` |
| Archivo de atajo | `content/atajos/<slug>.mdx` | `resumir-un-hilo-en-gmail.mdx` |
| `id` del reto/atajo | kebab-case, **igual al slug**, nunca cambia | `tu-cuaderno-de-consulta` |
| `id` de paso | kebab-case, único en todo el archivo, **nunca se reutiliza** | `subir-documentos` |

**Ids estables (I6):** el progreso de la gente se guarda por id de paso.
- Para **corregir** un paso: cambia el texto, deja el id.
- Para **reemplazarlo**: id nuevo, y el viejo no vuelve a usarse.
- Para **reordenar**: mueve el bloque; los ids no cambian.
- Si cambias pasos de un reto ya publicado, sube `version` en 1.

---

## 2.b Rutas: cómo organizar y sumar retos

Dos niveles: un **tronco común** obligatorio y **rutas temáticas** opcionales, organizadas por lo
que la persona logra (no por área: una ruta puede servir a varias áreas).

| Ruta (`ruta:`) | Para qué | Retos (en orden) | Niveles |
|---|---|---|---|
| *(tronco común)* | Lo básico para todos | Prompts que sirven · Tu cuaderno de consulta · Tu primer asistente · Configura Claude (`bloquea: false`) | 1 |
| `agentes` · Arquitectura de agentes | Delegar trabajo en agentes | Tu primer agente → Cadena de especialistas → Tu primer bucle agéntico → Un agente que delega → Equipo con control → Diseña tu sistema | 2 → 3 |
| `creativa` · Producción creativa | Piezas de marca, video y animación | Tu brandbook en la web → Animaciones con Remotion → Conecta la IA con DaVinci → Edición con IA y DaVinci | 3 |
| `gestion-proyectos` · Proyectos con IA | Seguimiento, estimación y riesgo | Tracker legible para la IA → Estimador con histórico → Radar de portafolio | 2 → 3 |
| *Sugeridas:* `documentos`, `datos`, `comunicacion` | | | |

**¿Dónde quedan las ideas?** En `content/plan.yml` (no en `content/retos/`): ideas, huecos y rutas
planeadas, con prioridad. No se publican; las ve el superadmin en `/admin/plan`. Cuando escribas el reto de
una idea, usa **el mismo `id`**: el checklist se marca solo al quedar `verificado`. Cómo se mantiene el
archivo: `docs/mapa-de-retos.md` §6. Una ruta nueva pasa de `rutas_planeadas` a `content/rutas.yml` con su
primer reto.

Reglas:
1. Cada ruta tiene **hasta 10 retos, uno por fase** (fases 3 a 10, entrega 2026-12-08) y sube de nivel. Las ramas
   empiezan en 2 si se puede y terminan en 3; el camino común (`camino-comun`) empieza en nivel 1.
2. **Todas las rutas se abren juntas** al terminar el tronco común. Dentro de una ruta, en orden.
3. **El área recomienda, no limita:** `areas` destaca la ruta "para ti" según la nivelación, pero
   cualquiera puede hacer cualquier ruta.
4. **La categoría es la habilidad** que entrena (`categorias`, 1 a 3) y sirve para filtrar; no
   tiene que coincidir con la ruta.
5. **Un reto nuevo va al final de su ruta.** Si se inserta en el medio, nadie pierde lo que ya
   tenía abierto (D15).
6. **Una ruta nueva se define una vez** en `content/rutas.yml`:

```yaml
creativa:
  titulo: Producción creativa
  descripcion: Piezas de marca, animación y video con IA, de la idea al archivo final.
  para_quien: Quien produce contenido visual o audiovisual.
  areas: [creativos, comunicaciones, marketing]   # recomendadas, no obligatorias
```

---

## 3. Frontmatter de un reto

Copia esta plantilla. Todos los campos se validan; un campo mal escrito hace fallar el build.

```yaml
---
id: tu-cuaderno-de-consulta
tipo: reto
titulo: Tu cuaderno de consulta                 # corto, sin punto final
resumen: Una frase con lo que vas a construir.
para_que_sirve: Una frase con lo que ganas en tu trabajo.
idea_clave: >-                  # recomendado en todo reto nuevo (opcional en el schema)
  De 3 a 5 líneas, entre 150 y 700 caracteres. Dice el concepto que hay detrás del reto y por qué
  funciona, no los pasos. Lenguaje simple, con tú, sin palabras técnicas sin explicar. Sin [[glosario]] por ahora.
categorias: [documentos-analisis]               # 1 a 3, ver tabla de valores; la primera es la principal
nivel: 1                                        # 1 | 2 | 3
areas: [todas]                                  # [todas] o lista de áreas, sin mezclar
recorrido: tronco-comun                         # tronco-comun | ruta
# ruta: creativa                                # SOLO si recorrido es ruta: id de content/rutas.yml
# bloquea: false                                # opcional: el reto no frena lo siguiente (D14)
orden: 2                                        # posición dentro del recorrido (o de la ruta)
# requiere_equipo: mac-apple                    # opcional: hoy solo mac-apple; se muestra como requisito
duracion_min: 40                                # 30 a 60
herramientas: [notebooklm]
version: 1
verificado: pendiente                           # AAAA-MM-DD cuando se probó en la cuenta real
aplicaciones:                                   # si areas es [todas]: al menos 1 por área, máx. 3 por área
  - area: marketing
    ejemplo: Una tarea real del área, no una categoría.
  - area: pm
    ejemplo: …
  - area: comunicaciones
    ejemplo: …
  - area: creativos
    ejemplo: …
  - area: legal
    ejemplo: …
antes_de_empezar:                               # 1 a 4 ítems, cada uno se puede tildar
  - Puedo entrar a NotebookLM con mi cuenta de trabajo
  - Elegí 2 o 3 documentos de mi trabajo, sin datos en rojo
entrega:
  instruccion: Sube una captura de tu cuaderno con la respuesta del paso 6.
  tipo: imagen                                  # imagen | link | texto
  pregunta:                                     # opcional, para medir impacto
    texto: ¿Cuántos minutos por semana te ahorraría?
    tipo: numero                                # numero | texto
materiales:                                     # lo imprescindible para HACER el reto (puede ser [])
  - titulo: Semáforo de datos de la Academia
    tipo: guia
    url: /recursos/semaforo-datos.txt
    para_que: Lo usas en el paso 1 para elegir qué documentos subir.
para_aprender_mas:                              # lecturas opcionales (puede omitirse)
  - titulo: Guía oficial de NotebookLM
    tipo: guia
    url: https://support.google.com/...
    duracion_min: 5
    idioma: en                                  # SOLO si no existe versión oficial en español
    requiere_codigo: false                      # true si hay que programar o usar una API key
---
```

### Valores válidos

| Campo | Valores |
|---|---|
| `categorias` (lista, 1 a 3) | `prompts-criterio` · `asistentes` · `automatizacion` · `documentos-analisis` · `contenido-creatividad` |
| `areas` / `aplicaciones[].area` | `todas` (solo en `areas`) · `marketing` · `pm` · `comunicaciones` · `creativos` · `legal` |
| `recorrido` | `tronco-comun` · `ruta` (profundización pasó a ser la ruta `agentes`) |
| `ruta` | un id de `content/rutas.yml` (sección 2.b). Cada ruta tiene su propio `orden` 1, 2, 3… |
| `bloquea` | `false` para un reto que depende de una sola herramienta o cuenta (p. ej. «Configura Claude»): queda abierto y no frena lo siguiente |
| `requiere_equipo` | `mac-apple` |
| tipo de recurso | `guia` · `video` · `plantilla` · `documento` · `herramienta` · `externo` |
| `idioma` | `en` (omitir si es español) |
| `herramientas` | texto libre en kebab-case: `gemini`, `notebooklm`, `gems`, `workspace-studio`, `n8n`, `claude-code`, `chatgpt`… |

### Reglas que el build revisa

- `verificado: pendiente` → el reto aparece como «Próximamente» y no se puede abrir.
  Con fecha de hace más de 120 días, `content:check` avisa.
- **Nivel 1 o 2:** ningún material ni lectura con `requiere_codigo: true`, y **nada se instala**.
- **Nivel 3:** se puede instalar (D10), siempre pidiéndoselo a Claude Code, sin permisos de
  administrador y explicando cada comando. Los repositorios recomendados ya los aprobó Ger (D11).
- `recorrido: ruta` exige `ruta`; los `orden` de una misma ruta no se repiten.
- Las `url` son `https://…` o rutas que **existen** en `public/` (si la ruta no está en el zip, falla).
- Cada material lleva `para_que`.

---

## 4. Cuerpo MDX

Orden fijo: pasos → `<SiAlgoFalla>` → `<ParaIrMasAlla>` (opcional). El resto de la página
(aplicaciones, antes de empezar, materiales, entrega) sale del frontmatter: **no lo repitas en el cuerpo**.

```mdx
<Paso id="crear-cuaderno" titulo="Crea un cuaderno nuevo">
  Entra a NotebookLM y toca «Crear cuaderno nuevo».

  <Media src="/media/tu-cuaderno-de-consulta/crear.mp4" descripcion="El cursor toca Crear cuaderno nuevo y se abre un cuaderno vacío" />
  <Recurso titulo="Qué es una fuente" tipo="guia" url="https://..." />
  <Ojo>Usa tu cuenta de trabajo, no la personal: los documentos quedan en esa cuenta.</Ojo>
  <DeberiasVer>Un cuaderno vacío con el botón «Agregar fuentes».</DeberiasVer>
</Paso>

<SiAlgoFalla>
  - **No aparece el botón:** …
  - **El documento no se sube:** …
  - **Responde cosas que no están en tus documentos:** …
</SiAlgoFalla>

<ParaIrMasAlla>
  Una variante opcional para quien terminó y quiere más.
</ParaIrMasAlla>
```

| Componente | Reglas |
|---|---|
| `<Paso id titulo>` | Una acción por paso (si dice "y después", son dos). Imperativo con tú. |
| `<DeberiasVer>` | **Exactamente uno** por paso, al final. Describe el tipo de resultado si cada persona usa su propio material. |
| `<Ojo>` | Máximo uno por paso, **antes** de `<DeberiasVer>`. Una o dos líneas. Va donde la gente suele equivocarse. |
| `<Media src descripcion>` | mp4/webm en loop, sin audio, ≤ 15 s y ≤ 2 MB. La `descripcion` es obligatoria. |
| `<Recurso titulo tipo url>` | Ayuda puntual dentro del paso. |
| `<SiAlgoFalla>` | Los 3 errores **reales** que aparecieron al probarlo. |
| `<Camino id>` | Solo en retos con `caminos` (sección 5). |
| `[[termino]]` | Enlaza al glosario. El término tiene que existir en `glosario.yml`. |

Texto: botones de otras herramientas exactos y entre «», español neutro con tú (nada de voseo),
ninguna palabra técnica sin `[[glosario]]`.

---

## 5. Caminos (obligatorios en nivel 2 y 3, opcionales en nivel 1)

Mismo concepto con distintas herramientas (D13). Nivel 1: sin caminos, salvo que el reto ofrezca `google` y `claude` (2026-12-16, «Configura tu asistente de IA»). Nivel 2 y 3: `caminos`
obligatorio, con al menos `google` y `claude` (`google` abarca Gems, Workspace Studio, Gemini en
Sheets o Gemini CLI). `n8n` y `chatgpt` son opcionales. Ninguna cuenta bloquea: tener la
herramienta es un requisito recomendado (D14). En el frontmatter:

```yaml
caminos:
  - id: n8n                                     # google | n8n | claude | chatgpt
    titulo: Con n8n (Gemini, Claude o GPT)
    requisitos: [Usuario en el n8n de la Academia]
  - id: claude
    titulo: Con Claude Code
    requisitos: [Un plan de Claude que incluya Claude Code]
```

En el cuerpo, los pasos comunes van sueltos y los de cada herramienta dentro de su `<Camino>`:

```mdx
<Paso id="disenar">…</Paso>
<Camino id="n8n">
  <Paso id="n8n-armar-flujo">…</Paso>
</Camino>
<Camino id="claude">
  <Paso id="claude-crear-subagente">…</Paso>
</Camino>
<Paso id="comparar">…</Paso>
```

- Cada camino del frontmatter tiene **un** bloque `<Camino>` con 1 a 3 pasos, y al revés.
- Los ids de paso son únicos en todo el archivo, incluidos todos los caminos.
- La entrega es la misma para todos los caminos.

---

## 6. Atajos y glosario

**Atajo** (`content/atajos/<slug>.mdx`): mismo frontmatter con `tipo: atajo` y **sin** `recorrido`,
`orden`, `nivel` ni `entrega`; `materiales` y `aplicaciones` opcionales; `duracion_min` de 5 a 15;
**2 a 4 pasos**. Siempre abierto; termina con el botón «Lo probé».

**Glosario** (`content/glosario.yml`), solo términos nuevos:

```yaml
fuente:
  termino: Fuente
  corta: Un documento que le das a NotebookLM para que responda con él.
  larga: Explicación de 2 o 3 líneas, en lenguaje simple, con un ejemplo.
```

---

## 7. `CAMBIOS.md` (obligatorio en cada entrega)

```markdown
# Entrega AAAA-MM-DD

## Nuevos
- content/retos/tronco-comun-02-tu-cuaderno-de-consulta.mdx

## Editados
- content/retos/tronco-comun-01-prompts-que-sirven.mdx — reescrito con Gemini; pasos nuevos: ...;
  ids retirados: ... (o "ids sin cambios")

## Retirados
- content/retos/tronco-comun-02-tu-primer-bot.mdx — n8n pasa a nivel 3

## Cambios al modelo (para llevar al spec)
- Regla nueva / campo nuevo / cambio de desbloqueo, con el porqué.

## Pendiente
- Videos de los pasos X, Y. Prueba con persona no técnica. Verificación en la cuenta.
```

---

## 8. Checklist antes de mandar

- [ ] Ningún paso repite algo ya enseñado en un reto anterior; desde el nivel 2, nada de pasos «Abre…» o «Entra…» (`docs/retos-contenido.md` §5, 1.b y 1.c)
- [ ] Cada archivo usa la plantilla de la sección 3 (o 6 si es atajo) y los valores de la tabla.
- [ ] Ids de pasos únicos; ningún id viejo reutilizado con otro significado.
- [ ] Cada paso tiene un `<DeberiasVer>` y como máximo un `<Ojo>`, antes del `<DeberiasVer>`.
- [ ] Todas las rutas `/recursos/…` y `/media/…` vienen en el zip.
- [ ] Todo `[[termino]]` existe en el glosario (el actual o el que mandas).
- [ ] Nivel 1–2 sin `requiere_codigo: true`; guías oficiales en español si existen.
- [ ] Cero datos confidenciales en textos, capturas, videos y muestras.
- [ ] `verificado` con fecha solo si se probó en la cuenta Enterprise; si no, `pendiente`.
- [ ] `CAMBIOS.md` dice qué es nuevo, qué se editó y qué se retira.
