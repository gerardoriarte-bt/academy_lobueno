# Encuesta de nivelación

## 1. Para qué sirve

1. **Ubicar a cada persona**: nivel (1 a 3) y área, para recomendarle por dónde empezar.
2. **Línea base de impacto**: la misma encuesta antes y después permite mostrarle a la
   dirección cuánto cambió el uso y el criterio, por persona y por área.
3. **Entender al equipo**: qué herramientas usan, qué los frena y qué tareas quieren
   automatizar. Es materia prima para escribir los retos por área.

## 2. Cuándo se responde

| Toma | Momento | Obligatoria |
|---|---|---|
| 1 · Línea base | Primer ingreso, antes de ver el catálogo | Sí |
| 2 · Cierre del tronco común | Al enviar la entrega del último reto del tronco | Sí |
| 3 · Seguimiento | 3 meses después de la toma 1 | Se ofrece al ingresar; se puede posponer |

- La toma 1 es **inmutable** (invariante I11). Cada re-toma es una fila nueva.
- Duración objetivo: **menos de 4 minutos**. Una pregunta por pantalla, con "Atrás".
- En v1 el nivel **no saltea retos** (el desbloqueo es en orden). Sirve para recomendar
  el orden de las ramas y para medir. Saltear retos queda como deuda (spec 1.b).

## 3. Preguntas (borrador, validar con 3 personas antes de lanzar)

| # | Pregunta | Tipo | Opciones y puntaje |
|---|---|---|---|
| P1 | ¿En qué área trabajas? | Única | Marketing · Project management · Comunicaciones · Creativos · Legal · Arquitectura · Otra → **no puntúa** |
| P2 | ¿Con qué frecuencia usas herramientas de IA (Gemini, ChatGPT, Copilot u otras) en tu trabajo? | Única | Nunca **0** · La probé alguna vez **1** · Algunas veces al mes **2** · Varias veces por semana **3** · Todos los días **4** |
| P3 | ¿Para qué la usas? | Múltiple | Redactar o corregir textos · Resumir documentos · Buscar ideas · Analizar datos · Crear imágenes · Automatizar tareas · Programar → **amplitud**: 0 opciones **0** · 1–2 **1** · 3–4 **2** · 5 o más **3** |
| P4 | Cuando la IA te da una respuesta, ¿qué haces normalmente? | Única | La uso tal cual **0** · La leo y corrijo lo que se ve raro **1** · Verifico los datos importantes en otra fuente **2** · Le pido que justifique y luego verifico **3** |
| P5 | ¿Alguna vez le diste a la IA un documento o un ejemplo para que responda basándose en eso? | Única | No **0** · Una vez **1** · Seguido **2** |
| P6 | ¿Has armado alguna automatización (n8n, Zapier, Make, macros)? | Única | No sé qué es **0** · Sé qué es, pero no he armado ninguna **1** · Armé alguna siguiendo un tutorial **2** · Armo las mías **3** |
| P7 | Le pides a la IA un resumen de un contrato y te da 5 puntos claros. ¿Qué haces antes de enviárselo a tu jefe? | Única | Lo envío, se ve bien **0** · Lo reescribo yo desde cero **1** · Reviso que los 5 puntos estén en el contrato **2** · Le pido que cite la cláusula de cada punto y las verifico **3** |
| P8 | ¿Qué tan cómodo te sientes probando una herramienta nueva sin que nadie te explique? | Escala 1–5 | **No puntúa nivel**; se reporta como "confianza" |
| P9 | ¿Qué es lo que más te frena para usar IA en tu trabajo? | Única | No sé por dónde empezar · No confío en las respuestas · No tengo tiempo para aprender · Me preocupa la confidencialidad · No veo para qué me sirve · Nada, ya la uso → **no puntúa** |
| P10 | Cuéntanos una tarea de tu semana que te gustaría que la IA hiciera por ti. | Texto libre, opcional | **No puntúa**; va al panel del superadmin |

## 4. Scoring (función pura en `lib/nivelacion/score.ts`)

```
uso      = P2 (0–4) + amplitud P3 (0–3) + P5 (0–2) + P6 (0–3)   → 0 a 12
criterio = P4 (0–3) + P7 (0–3)                                   → 0 a 6

nivel 1 · Inicial     si uso ≤ 4
nivel 2 · Intermedio  si uso entre 5 y 8
                      o si uso ≥ 9 pero criterio < 4
nivel 3 · Avanzado    si uso ≥ 9 y criterio ≥ 4
```

La regla del criterio es a propósito: **alguien que usa mucho la IA pero no la cuestiona no
es avanzado.** Es el perfil más riesgoso del grupo, sobre todo en legal.

La función recibe las respuestas y devuelve `{ nivel, uso, criterio }`. No lee fecha, orden
de respuesta ni nada externo (invariante I10).

## 5. Golden set

`tests/fixtures/nivelacion-golden.json`: 30 casos `{ respuestas, nivelEsperado }`. Tiene que
incluir los bordes:

- uso 4 / 5 y 8 / 9
- uso 12 con criterio 3 (→ 2) y uso 9 con criterio 4 (→ 3)
- P3 vacía, P3 con las 7 opciones
- todas las respuestas en 0

Antes de lanzar: 3 personas reales responden y Ger confirma que el nivel "se siente bien".
Si no, se ajustan los umbrales **y el golden set en el mismo commit**.

## 6. Qué se muestra

- **A la persona**: su nivel en lenguaje humano ("Estás empezando: arrancamos por lo básico")
  y por dónde seguir. Nunca un puntaje numérico.
- **Al superadmin**: distribución de niveles por área, comparación entre tomas
  (Δ nivel, Δ P2 frecuencia, Δ criterio), respuestas a P9 agrupadas y lista de P10.
- **Vistas para compartir con la dirección**: siempre agregadas por área y solo si el área
  tiene 3 personas o más, para que nadie quede identificado.
