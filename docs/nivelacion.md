# Evaluación inicial (antes «encuesta de nivelación»)

Reemplaza a la encuesta de nivelación v1 (nadie la respondió). Viene de la entrega 2026-12-01g del
dueño. Cuestionario `2`, puntaje `2`.

## 1. Para qué sirve

1. **Ubicar a cada persona**: nivel (1 a 3) y área, para recomendarle por dónde empezar.
2. **Dar la foto de adopción de IA de la empresa**: uso, profundidad, cuentas, cuidado de datos,
   ahorro, entorno y tiempo para aprender. Está pensada para poder usarse después con clientes de Buentipo.
3. **Línea base de impacto**: la misma evaluación antes y después permite medir el cambio.
4. **Materia prima para los retos**: barreras, tareas que la gente quiere automatizar y candidatos a referente.

## 2. Cuándo se responde

| Toma | Momento | Obligatoria |
|---|---|---|
| 1 · Línea base | Primer ingreso, antes de ver el catálogo | Sí |
| 2 · Cierre del tronco común | Al enviar la entrega del último reto del tronco | Sí |
| 3 · Seguimiento | 3 meses después de la toma 1 | Se ofrece al ingresar; se puede posponer |

- **Piloto: solo la toma 1.** Las tomas 2 y 3 y el Δ agregado son TODO (la función pura del Δ por persona ya existe).
- La toma 1 es **inmutable** (invariante I11). Cada re-toma es una fila nueva.
- Duración objetivo: **menos de 7 minutos**. Una pregunta por pantalla, con «Atrás». Si pasa de 7 minutos
  con 3 a 5 personas de áreas distintas, se saca E5 primero (pendiente de medir).
- En v1 el nivel **no saltea retos**.

## 3. Preguntas (cuestionario v2)

Se guardan por **id de opción**. Obligatorias todas salvo E5, E6 y E16.

| # | Pregunta | Tipo | Opciones y puntaje |
|---|---|---|---|
| E1 | ¿En qué área trabajas? | Única | Misma taxonomía de áreas + Otra → no puntúa |
| E2 | ¿Lideras un equipo? | Única | Sí · No → no puntúa |
| E3 | ¿Cuántos días de la semana pasada usaste IA en tu trabajo? | Única | 0 días **0** · 1 día **1** · 2 días **2** · 3 o 4 días **3** · Los 5 días **4** |
| E4 | ¿Qué herramientas de IA usaste en el último mes, y con qué cuenta? | Grilla | Filas: Gemini · ChatGPT · Claude · Copilot · Otra. Columnas: No la usé · Cuenta de la empresa · Cuenta personal. Las 5 filas son obligatorias. No puntúa |
| E5 | La última vez que usaste IA en el trabajo, ¿para qué fue? | Texto corto, opcional | No puntúa; va al reporte |
| E6 | ¿Para qué la usas? | Múltiple, opcional | 7 opciones → **amplitud**: 0 **0** · 1–2 **1** · 3–4 **2** · 5 o más **3** |
| E7 | ¿Qué frase describe mejor cómo usas la IA hoy? | Única | No la uso **0** · preguntas sueltas **1** · contexto y ejemplos **2** · asistentes o plantillas que reuso **3** · automatizaciones o agentes **4** |
| E8 | Cuando la IA te da una respuesta, ¿qué haces normalmente? | Única | **0 a 3** (la anterior P4) |
| E9 | Resumen de un contrato: ¿qué haces antes de enviárselo a tu jefe? | Única | **0 a 3** (la anterior P7) |
| E10 | Documento de un cliente con nombres, teléfonos y montos: ¿qué haces? | Única | Pego tal cual **0** · en la IA de la empresa **1** · quito los datos **2** · reviso las reglas **3**. No puntúa nivel: «cuidado de datos» y regla de perfil |
| E11 | ¿Sabes qué información puedes usar con IA? | Única | Sí · Más o menos · No → «conoce las reglas» |
| E12 | ¿Cuánto tiempo te ahorra la IA en una semana normal? | Única | Nada · <1 h · 1–3 h · 3–5 h · >5 h → línea base de ahorro |
| E13 | En tu equipo, el uso de IA… | Única | Se fomenta · cada uno por su lado · genera desconfianza · no se habla → «entorno» |
| E14 | ¿Qué es lo que más te frena? | Única | La anterior P9 |
| E15 | ¿Cuánto tiempo por semana podrías dedicar a aprender? | Única | Nada · 30 min · 1 h · 2 h o más |
| E16 | Una tarea de tu semana que te gustaría que la IA hiciera por ti | Texto libre, opcional | Va al reporte |
| E17 | ¿Te gustaría ser referente de IA en tu área? | Única | Sí · Tal vez · No → lista de candidatos |

**Texto de privacidad**, en la misma pantalla de E4, antes de la pregunta:

> Tus respuestas sobre herramientas y cuentas solo se ven agrupadas por área. No es para
> controlar: es para saber qué herramientas necesita el equipo.

## 4. Puntaje (funciones puras en `lib/nivelacion/score.ts`)

```
uso      = E3 (0–4) + amplitud E6 (0–3) + E7 (0–4)   → 0 a 11
criterio = E8 (0–3) + E9 (0–3)                       → 0 a 6

nivel 1 · Inicial     si uso ≤ 4
nivel 2 · Intermedio  si uso entre 5 y 7
                      o si uso ≥ 8 pero criterio < 4
nivel 3 · Avanzado    si uso ≥ 8 y criterio ≥ 4
```

La regla del criterio es a propósito: **alguien que usa mucho la IA pero no la cuestiona no es
avanzado.** Las funciones reciben las respuestas y no leen fecha, orden de respuesta ni nada externo
(invariante I10).

**Perfil**, solo para el reporte de la empresa. **No se le muestra a la persona.**

| Perfil | Regla |
|---|---|
| Entusiasta sin red | uso ≥ 8 y criterio < 4, **o** cualquier persona con cuenta personal en E4 y E10 ≤ 1 |
| Avanzado | uso ≥ 8 y criterio ≥ 4 |
| Cauteloso | uso ≤ 7 y criterio ≥ 4 |
| Inicial | uso ≤ 7 y criterio < 4 |

Se evalúa en ese orden: la regla de la cuenta personal gana también sobre «Avanzado» (decisión del maker,
el CAMBIOS.md dice «cualquier uso»; confirmar con el dueño).

## 5. Indicadores por toma (`lib/nivelacion/indicadores.ts`)

Se calculan de forma pura desde las respuestas crudas (se pueden recalcular: I18). Nada se guarda.

| Indicador | Regla |
|---|---|
| Uso semanal | E3 de 3 días o más |
| Profundidad | distribución de E7 |
| Uso con cuenta personal | al menos una herramienta con «Cuenta personal» en E4 |
| Cuidado de datos | E10 de 2 o más |
| Conoce las reglas | «Sí» en E11 |
| Ahorro declarado | mediana ordinal de E12 (con cantidad par, la opción inferior) |
| Entorno | distribución de E13 |
| Tiempo para aprender | distribución de E15 |

**Δ entre tomas** (`calcularDelta`): Δ nivel, Δ uso semanal, Δ cuenta personal, Δ ahorro. Recalcula ambas
tomas con los mismos umbrales. Lista y probada; la comparación en pantalla es TODO (las tomas 2 y 3 están
fuera del piloto).

## 6. Golden set

`tests/fixtures/nivelacion-golden.json`: 30 casos con `uso`, `criterio`, `nivelEsperado` y `perfilEsperado`
**calculados a mano** desde este documento. Cubre uso 4/5, 7/8, uso 8 con criterio 3 y 4, uso 11 con criterio 3,
E6 vacía y con las 7 opciones, y los cuatro perfiles (incluida la regla de la cuenta personal). Si se mueve un
umbral o un puntaje, se cambia el archivo **y** `SCORING_VERSION` en el mismo commit.

Antes de lanzar: 3 personas reales la responden, se mide el tiempo y Ger confirma que el nivel «se siente bien».

## 7. Qué se muestra

- **A la persona**: su nivel en lenguaje humano («Estás empezando: arrancamos por lo básico») y por dónde
  seguir. Nunca un puntaje numérico ni su perfil.
- **Al superadmin, en `/admin/evaluacion`** (solo él; el superadmin queda fuera de los agregados, D7):
  - Por área y en total: distribución de niveles y de perfiles, uso semanal, profundidad, cuenta personal,
    cuidado de datos, conoce las reglas, ahorro (mediana), entorno, tiempo para aprender, barreras (E14) y
    herramientas por tipo de cuenta.
  - **Privacidad**: un grupo con menos de 3 personas no se muestra desagregado. Las áreas chicas y «Otra» se
    juntan en «Otras áreas»; si ese resto quedara con 1 o 2 personas, se le suma el área visible más pequeña
    (si no, «total − áreas» deja al descubierto a quien quedó fuera). Con menos de 3 personas en total no hay
    ni total ni textos.
  - Las listas de E5 y E16 salen sin nombre ni área, en orden alfabético.
  - **Candidatos a referente (E17)**: la única vista con nombres.
- **En Admin · Personas**: nivel, área y la tarea de E16 de cada persona (como antes la de P10).
