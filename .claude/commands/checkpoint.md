---
description: Escribe el checkpoint de un hilo de trabajo puntual
argument-hint: <slug-del-hilo>
---

Escribe el checkpoint del hilo `$ARGUMENTS` en `docs/hilos/$ARGUMENTS.md`
(si no existe, créalo a partir de `docs/hilos/_plantilla.md`).

1. Lee el hilo actual, la sección 6 del spec y `git log` desde la fecha de `actualizado:`.
2. Reescribe las 4 secciones (no agregues un historial: lo hecho ya está en el git log):
   - **Dónde quedó**: el estado real, con evidencia (tests, slices cerrados).
   - **Decisión pendiente**: lo primero que hay que responder al retomar, antes de abrir código.
   - **Por qué frené**.
   - **Descartado y por qué**: suma lo que se descartó en esta sesión; no borres lo anterior.
3. Actualiza `actualizado:` con la fecha de hoy.
4. Actualiza la fila del hilo en `docs/hilos/INDEX.md` (estado, fecha, decisión pendiente).
5. Muéstrame el diff.
