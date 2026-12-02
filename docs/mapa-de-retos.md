# Mapa de retos · Academy LoBueno

Cómo se organizan los retos por nivel y por área, y dónde va cada reto nuevo. Este documento manda
sobre el orden. El formato de los archivos está en `docs/guia-entrega-contenido.md` y el modelo en
`docs/retos-contenido.md`.

Responsable del mapa: Claude, por pedido del dueño (2026-12-02). El dueño propone retos y Claude los
ubica con las reglas de este documento.

---

## 1. Cómo se sube de nivel

Cada nivel es una **forma de trabajar con la IA**, no una dificultad abstracta. Para pasar al siguiente
hay que dominar el anterior.

| Nivel | La persona… | Herramientas típicas | Prohibido |
|---|---|---|---|
| **1 · Inicial** | **Usa** la IA con criterio: pide bien, consulta sus documentos, verifica, arma un asistente simple | Gemini, NotebookLM, skills de Workspace, Claude (chat y proyectos) | Instalar cosas, código, conectar sistemas |
| **2 · Intermedio** | **Conecta piezas sin código**: flujos que corren solos, hojas que la IA entiende, conectores | Workspace Studio, NotebookLM con fuentes que se sincronizan, conectores de Claude, tareas programadas | Instalar, código, claves de API |
| **3 · Avanzado** | **Construye e integra**: agentes, herramientas externas, código asistido, sistemas de varios pasos | n8n, Claude Code, Gemini CLI, MCP, Vercel | Pagar o crear claves de API la propia persona (lo resuelve Ger una vez para todos) |

Las habilidades que se construyen, en orden:
**pedir bien → consultar con criterio → delegar en un asistente → automatizar un flujo → diseñar agentes.**

---

## 2. La estructura

```
TRONCO COMÚN (nivel 1, obligatorio, en orden, ~2 h 30 min)
  1 Prompts que sirven ─ 2 Tu cuaderno de consulta ─ 3 Tu primer asistente
  4 Configura Claude (abierto, no bloquea)
        │
        ▼  al terminar 1–3 se abren TODAS las rutas a la vez
RUTAS (nivel 2 → 3, opcionales, en orden dentro de cada una)
  ├─ Transversales (sirven a todas las áreas)
  │    · agentes            Arquitectura de agentes
  │    · datos       [*]    Datos y reportes con IA
  └─ De oficio (se recomiendan según el área de la evaluación)
       · creativa           Producción creativa
       · gestion-proyectos  Proyectos con IA
       · documentos  [*]    Documentos y contratos
       · comunicacion [*]   Contenido y comunicación
ATAJOS (10–15 min, siempre abiertos, no cuentan para desbloquear)
  Uno por función nativa de Workspace (Gmail, Meet, Docs, Sheets, Drive).

[*] ruta nueva propuesta: se crea cuando tenga al menos 3 retos.
```

### 2.1 Tronco común: decisión de orden (2026-12-02)

| Orden | Reto | Qué se lleva la persona | Por qué va ahí |
|---|---|---|---|
| 1 | Prompts que sirven | Su plantilla de 5 partes | Todo lo demás se apoya en pedir bien |
| 2 | Tu cuaderno de consulta | Un cuaderno con sus documentos | Enseña a trabajar con fuentes y a detectar cuándo la IA inventa |
| 3 | Tu primer asistente (skill) | Su primera skill de Workspace | Junta los dos anteriores: instrucciones (1) y archivos de referencia (2) |
| 4 | Configura Claude | Claude listo para su trabajo | `bloquea: false`: no todos tienen cuenta (D14). Abre los caminos de Claude en las rutas |

El tronco común queda en **3 retos obligatorios más 1 opcional**. Un reto nuevo solo entra al tronco si
lo necesitan **todas** las personas y además es base de varias rutas. Si no, va a una ruta.

### 2.2 Rutas: forma de escalera

- Cada ruta tiene **de 3 a 6 retos**.
- **Empieza en nivel 2** siempre que se pueda, para que nadie salte del tronco a instalar cosas.
- **Termina en nivel 3.**
- El primer reto de cada ruta pide solo el tronco común; los siguientes piden el anterior de la ruta.
- Todo reto de nivel 2 y 3 tiene caminos `google` y `claude` (D13).

| Ruta | Para quién | Áreas recomendadas | Retos hoy | Escalera |
|---|---|---|---|---|
| `agentes` | Quien repite tareas y quiere delegarlas | todas | 6 | 2 → 3 ✓ |
| `gestion-proyectos` | Quien lleva proyectos | pm | 3 | 2 → 2 → 3 ✓ |
| `creativa` | Quien produce piezas visuales y audiovisuales | creativos, comunicaciones, marketing | 4 | 3 → 3 ✗ (**falta la entrada en nivel 2**) |
| `datos` [*] | Quien arma reportes o decide con números | marketing, pm | 0 | — |
| `documentos` [*] | Quien redacta, revisa o compara documentos largos | legal, pm, comunicaciones | 0 | — |
| `comunicacion` [*] | Quien escribe para públicos internos o externos | comunicaciones, marketing | 0 | — |

### 2.3 Cobertura por área

Lo que tiene hoy cada área después del tronco común.

| Área | Rutas recomendadas | Estado |
|---|---|---|
| Marketing | agentes, creativa · datos, comunicacion [*] | Bien con agentes; le falta una ruta propia de nivel 2 |
| Project management | gestion-proyectos, agentes | Cubierta |
| Comunicaciones | creativa, agentes · comunicacion [*] | Creativa arranca en nivel 3: falta la entrada |
| Creativos | creativa | Solo nivel 3: falta la entrada |
| Legal | agentes · documentos [*] | **Sin ruta propia**: es la prioridad |
| Otra | todas (ninguna destacada) | Ve todo; no hay recomendación |

---

## 3. Dónde va un reto nuevo (la regla de ubicación)

Para cada idea que llegue, se responden estas preguntas en orden:

1. **¿Workspace o Claude ya lo hacen solos, en 10–15 minutos?** → **Atajo.** No es reto.
2. **¿Qué se lleva la persona al terminar?** Si no hay un resultado concreto que siga usando
   (una plantilla, un cuaderno, una skill, un flujo, un agente), se reformula hasta que lo haya.
3. **¿Qué nivel?** Se ve en la tabla de la sección 1:
   - se usa la herramienta tal cual → nivel 1;
   - se conectan piezas sin código → nivel 2;
   - se instala, se programa o se integra algo externo → nivel 3.
4. **¿Para quién?**
   - Lo necesitan todas las personas y es base de varias rutas → tronco común (muy raro).
   - Sirve a todas las áreas → ruta transversal (`agentes` o `datos`).
   - Sirve a un oficio → ruta de oficio, aunque la usen varias áreas.
5. **¿En qué lugar de la ruta?** Al final, si sube de nivel. Si es la entrada que le falta a una
   ruta (nivel 2 en `creativa`), va primero: insertar no re-bloquea a nadie (D15).
6. **¿Cabe?** Si la ruta ya tiene 6 retos, el nuevo reemplaza al más débil o abre una ruta hermana.
7. **¿Depende de una sola marca?** Necesita caminos `google` y `claude` (D13). Si solo existe en una
   herramienta, en nivel 1 se marca `bloquea: false`; en rutas, se busca el equivalente.

Cuando el dueño manda una idea, Claude responde con una línea por reto:
**`ruta · orden · nivel · categoría · qué se lleva · qué falta para escribirlo`**.

---

## 4. Lo que falta escribir (prioridad)

| Prioridad | Qué | Por qué |
|---|---|---|
| 1 | **Ruta `documentos`**: 3 retos de nivel 2 → 3, por ejemplo comparar versiones de un contrato, un cuaderno de normas que se sincroniza y un revisor de cláusulas con skill | Legal no tiene ruta propia |
| 2 | **Entrada en nivel 2 de `creativa`**, por ejemplo imágenes y piezas de marca con Gemini y una skill de tono de marca | Creativos y comunicaciones saltan del nivel 1 al 3 |
| 3 | **Ruta `datos`**: 3 retos, por ejemplo analizar una hoja con Gemini en Sheets, un reporte semanal que se arma solo y un tablero | Marketing y PM deciden con números |
| 4 | **Atajos**: 5 a 8, uno por función nativa (resumir un hilo en Gmail, notas de Meet, Gemini en Docs y Sheets, buscar en Drive) | Ganancias rápidas que enganchan |
| 5 | **Ruta `comunicacion`** | Cuando haya 3 retos |

---

## 5. Lo que cambia ya en la plataforma

- Tronco común: 1 Prompts · 2 Cuaderno · 3 Tu primer asistente (skill, versión del dueño de la
  entrega 02c) · 4 Configura Claude (`bloquea: false`).
- La migración de Gems a skills de la entrega 02c entra completa.
- La ruta `agentes` pasa a recomendarse para **todas** las áreas, porque es transversal.
- Las rutas nuevas (`datos`, `documentos`, `comunicacion`) **no se publican** hasta tener 3 retos. No
  se muestran rutas vacías.
