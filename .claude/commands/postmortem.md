---
description: Registra un "funciona pero limitado" que se le escapó al challenger
argument-hint: <qué pasó>
---

Registra un escape en `docs/escapes.md`: $ARGUMENTS

1. Pregúntame lo que falte para completar la fila: fecha, qué pasó, cómo se descubrió.
2. Decide qué **dimensión** del challenger debió agarrarlo (contradicciones, estados no
   definidos, seguridad y privacidad, concurrencia, medición, operación, usuario no técnico,
   invariantes débiles). Si no encaja en ninguna, propón una dimensión nueva.
3. Agrega la fila a la tabla de `docs/escapes.md`.
4. Revisa las filas anteriores: si es la segunda vez que aparece la misma dimensión en otro
   contexto, es un **patrón**. Propón el cambio a `.claude/agents/challenger.md` y, si aplica,
   un invariante nuevo para el spec.
5. Acción: invariante nuevo, test nuevo o cambio al challenger. Muéstrame los diffs antes de aplicarlos.
