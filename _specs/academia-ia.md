# Spec: Academia IA · Buentipo (v1)
branch: claude/feature/academia-ia-v1
fecha: 2026-11-30
estado: draft  ← pasa a "aprobado" recién después del challenger

## 0. Resumen

- **Qué construimos:** una plataforma web interna donde el equipo hace retos de IA de 30 a
  60 minutos, paso a paso, y el superadmin mide avance, uso y feedback.
- **Por qué ahora:** el primer semestre de 2027 está enfocado en adopción. Sin plataforma,
  Ger pierde visibilidad rápido porque el equipo no documenta.
- **Para quién:** 10 a 15 personas al arranque (marketing, PMs, creativos, comunicaciones,
  legal, arquitectura), mayoría no técnica. Un superadmin (Ger).
- **"Done" se ve así** (meta propuesta, ajustable):
  - ≥ 10 de las primeras 15 personas terminan el tronco común en 6 semanas desde el lanzamiento.
  - Ger responde "¿quién está trabado y en qué paso?" en menos de 1 minuto desde el panel.
  - La nivelación se puede comparar antes/después por persona y por área.

## 1. Alcance

**Incluye**
1. **UX/UI**: interfaz muy fácil para no técnicos, estética sobria en escala de grises con un
   único naranja de acento (`docs/ux-ui.md`).
2. **Encuesta de nivelación**: obligatoria en el primer ingreso, re-toma al terminar el tronco
   común y a los 3 meses (`docs/nivelacion.md`).
3. **Retos organizados** por categoría, nivel y área, con recorrido secuencial (tronco común →
   ramas por área) y catálogo filtrable (`docs/retos-contenido.md`).
4. **Recursos de apoyo** en cada reto y en cada paso: links, plantillas, documentos de muestra,
   videos y glosario.
5. **Panel del superadmin**: avance por persona y por reto, uso de la plataforma, cola de
   entregas, bandeja de feedback, nivelación antes/después, export CSV (`docs/admin-metricas.md`).
6. Login con allowlist, roles `participante` y `superadmin`.

**NO incluye**
- Editor de retos en la web (los retos se escriben en MDX dentro del repo).
- Ejecutar modelos de IA dentro de la plataforma (los retos se hacen en Gemini o en n8n).
- Rankings, puntos, medallas ni comparación entre personas.
- Notificaciones por email o chat.
- Multi-idioma.

## 1.b Lo que esto NO resuelve (deuda aceptada — 2026-11-30)

| Deuda | Por qué se acepta | Cuándo revisar |
|---|---|---|
| Rol `referente` de área (ver y acompañar a su equipo) | Con 15 personas alcanza un superadmin | Si se abre a otras empresas del grupo |
| Editor web de contenido | Ger escribe MDX; un CMS es un proyecto aparte | Si otra persona tiene que publicar retos |
| Recordatorios automáticos | Se pueden disparar desde n8n leyendo la base | Después del piloto |
| Saltear retos según el nivel | Se decidió desbloqueo en orden | Cuando haya datos de los más rápidos |
| Registro con email y contraseña | Todo el grupo usa Google Workspace; suma hashing, verificación de email y recuperación de contraseña | Cuando entre alguien sin cuenta de Workspace |

## 1.c Decisiones

### Tomadas (2026-11-30)

| # | Decisión |
|---|---|
| D1 | **El siguiente reto se desbloquea al enviar la entrega.** La revisión de Ger es asincrónica (aprobar / pedir ajuste) y no frena el avance. |
| D2 | **Login con Google Workspace** (OAuth) + allowlist **por email**, no por dominio, así entran personas de cualquier empresa del grupo. Más adelante se suma registro con email y contraseña (ver 1.b): la capa de auth se diseña desde S1 para que agregar ese método no cambie usuarios, roles ni allowlist. |

### Pendientes (resolver antes del slice indicado)

| # | Decisión | Recomendación por defecto | Antes de |
|---|---|---|---|
| D3 | ¿El feedback puede ser anónimo? | Sí, opcional en cada envío, sin ningún vínculo con la persona (I14). "Me trabé" nunca es anónimo: Ger necesita saber a quién ayudar. | S7 |
| D4 | ¿Dónde se guardan las capturas de las entregas? | MinIO en Coolify, bucket privado, URLs firmadas de vida corta. | S4 |

## 2. Slices

Ordenados por severidad × probabilidad de bug.

1. **S1 · Acceso y base** — Auth con allowlist, roles, protección de `/admin`, layout con
   tokens de diseño, shell de navegación. Invariantes: I1, I2, I15, I16.
2. **S2 · Contenido y catálogo** — Schema de retos (Zod), `content:check`, catálogo con filtros
   por categoría, nivel y área, estados de tarjeta. Invariantes: I8, I9.
3. **S3 · Reto y progreso** — Página de reto, pasos desplegables, marcar hecho, recursos de
   apoyo, desbloqueo secuencial, desbloqueo manual. Invariantes: I4, I5, I6, I7.
4. **S4 · Entregas y revisión** — Subida de captura, cola de revisión, aprobar / pedir ajuste.
   Invariantes: I3, I5.
5. **S5 · Nivelación** — Encuesta, scoring, línea base inmutable, re-tomas, recomendación de
   ruta. Invariantes: I3, I10, I11.
6. **S6 · Eventos y panel superadmin** — Catálogo de eventos, KPIs, vistas por persona y por
   reto, alertas, export. Invariantes: I12, I13.
7. **S7 · Feedback** — Rating al terminar un reto, "Me trabé" por paso, comentario global,
   seguimiento de uso real a los 7 días, bandeja admin. Invariantes: I3, I14.

## 3. Invariantes — EL ORÁCULO

> Si no sabés cómo romper un invariante en un test, no es un invariante: es un deseo.

| # | Invariante | Cómo se viola | Severidad | Origen |
|---|---|---|---|---|
| I1 | Solo los emails activos en la allowlist pueden iniciar sesión, **con cualquier método de login** (hoy Google; mañana email y contraseña). Un email fuera de la lista ve "Pide acceso a Ger" y no se crea ningún usuario. | El callback de OAuth crea el usuario para cualquier cuenta de Google; o un método nuevo de login no pasa por la allowlist | crítico | base |
| I2 | Toda ruta y endpoint de `/admin` responde 403 (o redirige) a un participante, verificado en el servidor. | El gate está solo en el menú; la URL directa funciona | crítico | base |
| I3 | Un participante nunca puede leer ni descargar entregas, respuestas de encuesta o feedback de otra persona. | `GET /api/entregas/:id` sin chequeo de dueño; URL de archivo pública o adivinable | crítico | base |
| I4 | Un reto bloqueado no se puede abrir ni recibir entregas por URL directa ni por API. | El candado está solo en la tarjeta del catálogo | alto | base |
| I5 | Marcar un paso, desmarcarlo o enviar una entrega es idempotente: doble clic, reintento o dos pestañas no duplican progreso, entregas ni eventos. | Insert sin unique `(user, reto, paso)` o sin idempotency key | alto | base |
| I6 | El progreso se ancla a ids estables de paso: reordenar o agregar pasos a un reto publicado no corrompe el progreso existente. | El progreso se guarda por índice del paso | alto | base |
| I7 | El reto N+1 de un recorrido se abre solo cuando el N tiene una entrega enviada (D1), salvo desbloqueo manual del superadmin, que queda registrado como evento. Que Ger pida un ajuste no vuelve a bloquear lo ya abierto. | El desbloqueo se calcula en el cliente, ignora el orden del recorrido o espera la aprobación | alto | base |
| I8 | Ningún reto llega a producción si su frontmatter no valida el schema (categoría, nivel, áreas, duración, pasos con id, "Deberías ver", recursos con URL). | El build pasa con un campo faltante o una categoría inventada | alto | base |
| I9 | Cero links rotos en recursos de apoyo y pasos. | Un recurso externo cambia de URL y nadie se entera | medio | base |
| I10 | El nivel que asigna la nivelación es una función pura y determinística de las respuestas, cubierta por el golden set. | El scoring depende del orden de las respuestas o de la fecha | alto | base |
| I11 | La primera toma de la nivelación (línea base) es inmutable; las siguientes se guardan como tomas nuevas. | Upsert sobre la misma fila: se pierde el antes/después | alto | base |
| I12 | Cada métrica del panel se puede recalcular desde eventos + tablas de dominio y da el mismo número. | Un contador que se incrementa aparte de los eventos | alto | base |
| I13 | Cada evento se registra una sola vez, con usuario, tipo, reto, paso (si aplica) y timestamp **del servidor**. | El cliente manda su hora; un reintento duplica el evento | alto | base |
| I14 | El feedback anónimo no guarda `user_id` ni nada que lo vincule (tampoco en eventos ni logs). | Se emite `feedback_enviado` con el `user_id` del anónimo | alto | base |
| I15 | Contraste AA en todo texto; ningún estado se comunica solo con color (siempre texto o ícono). | Texto en naranja `#F97316` sobre blanco (2.8:1) | medio | base |
| I16 | Todos los flujos del participante se completan con teclado y funcionan a 375 px de ancho. | Desplegable hecho con `div` + `onClick` | medio | base |

### Qué inyecta el checker (mutation dirigido)

- **I1**: sacar el chequeo de allowlist en el callback → el test de login con email ajeno debe ponerse rojo. Cuando se sume email y contraseña, el mismo test corre también por ese método.
- **I2**: borrar el guard server-side de `/admin` → request de participante a `/admin/personas` debe fallar el test.
- **I3**: sembrar dos personas con entregas; quitar el filtro por dueño → A no debe ver la de B.
- **I4**: quitar el gate de desbloqueo en la ruta del reto → GET directo a un reto bloqueado debe fallar el test.
- **I5**: quitar el unique o la idempotency key → 3 requests paralelos reales deben dejar 1 fila.
- **I6**: guardar por índice → test que reordena pasos de un reto con progreso debe ponerse rojo.
- **I10**: romper un umbral del scoring → el golden set debe fallar.
- **I11**: cambiar insert por upsert → el test de re-toma debe ponerse rojo.
- **I12**: duplicar un evento a mano → el KPI recalculado debe diferir y el test debe detectarlo.
- **I14**: incluir `user_id` en el evento de feedback anónimo → grep de tablas y logs debe encontrarlo.
- **I15/I16**: cambiar un token a `#F97316` para texto → axe-core en CI debe fallar.

## 4. Condición de corte por slice

Un slice se cierra SOLO cuando sus tests:
1. pasan con el código actual, Y
2. fallan al inyectar el bug a propósito (mutation).

## 5. Evidencia requerida

- Output crudo de Vitest/Playwright con y sin la mutación.
- Reporte de axe-core sin violaciones serias en las vistas del slice.
- `pnpm content:check` en verde (S2 en adelante).
- Para S6: captura del panel + la query que recalcula cada KPI desde eventos.

## 6. State (memoria externa del loop)

| Inv | Test | Pasa actual | Rojo al mutar | Cerrado |
|---|---|---|---|---|
| I1 | | ⬜ | ⬜ | ⬜ |
| I2 | | ⬜ | ⬜ | ⬜ |
| I3 | | ⬜ | ⬜ | ⬜ |
| I4 | | ⬜ | ⬜ | ⬜ |
| I5 | | ⬜ | ⬜ | ⬜ |
| I6 | | ⬜ | ⬜ | ⬜ |
| I7 | | ⬜ | ⬜ | ⬜ |
| I8 | | ⬜ | ⬜ | ⬜ |
| I9 | | ⬜ | ⬜ | ⬜ |
| I10 | | ⬜ | ⬜ | ⬜ |
| I11 | | ⬜ | ⬜ | ⬜ |
| I12 | | ⬜ | ⬜ | ⬜ |
| I13 | | ⬜ | ⬜ | ⬜ |
| I14 | | ⬜ | ⬜ | ⬜ |
| I15 | | ⬜ | ⬜ | ⬜ |
| I16 | | ⬜ | ⬜ | ⬜ |

### Hallazgos del challenger
Corrida 2026-11-30 (incluye la línea de corte del piloto del 9-dic). Estado: **pendientes de resolver**.

| # | Tipo | Hallazgo | Propuesta |
|---|---|---|---|
| B1 | BLOQUEANTE | Los eventos se escriben recién en S6, pero S1–S4 ya los generan | `lib/events` + I13 en S1; cada slice emite sus eventos. I17 |
| B2 | BLOQUEANTE | La toma 1 no guarda la versión de las preguntas ni del scoring | Respuestas crudas + `cuestionario_version` + `scoring_version`. I18 |
| B3 | BLOQUEANTE | D4 abierta con S4 adentro; reglas de archivos y links | Resolver D4; https only, png/jpg/webp ≤ N MB, sin EXIF, URL firmada. I19 |
| B4 | BLOQUEANTE | El ciclo de una entrega no está definido (reenvío tras ajuste) | Estados `enviada → aprobada` o `ajuste_pedido`; cada reenvío es una fila nueva. I20 |
| B5 | BLOQUEANTE | "Me trabé" sale el día 1 sin dónde verlo | Visible en el admin mínimo con persona, reto, paso y motivo. I21 |
| B6 | BLOQUEANTE | Desactivar a alguien o cambiarle el rol no corta su sesión; email sin normalizar | Efecto en la siguiente request; email en minúsculas, `email_verified`. I22 |
| B7 | BLOQUEANTE | Cómo nace el primer superadmin; se puede quedar en cero | `SUPERADMIN_EMAIL` en el seed; siempre ≥ 1 activo. I23 |
| B8 | BLOQUEANTE | No hay backups ni restauración de Postgres y MinIO | `pg_dump` diario fuera del VPS + una restauración probada antes del 9-dic |
| B9 | BLOQUEANTE | Ley 1581: falta la autorización de tratamiento de datos | Pantalla de autorización versionada antes de la toma 1; supresión por anonimización. I24 |
| E1–E7 | DEUDA | Toma 2 tarde · rating y uso real perdidos en el piloto · sin ramas el día 1 · contenido "Próximamente" · links externos después del deploy · anonimato con N chico · cambios de contenido vs. desbloqueos | Ver hilo `academia-v1` |
| M1–M5 | MENOR | Nombre de archivo y P1 vs. taxonomía · sesión, idempotencia y zona horaria de eventos · mutaciones faltantes para I7, I8, I9 e I13 · Ger fuera de los KPIs · borrador de la toma 1 | Ver hilo `academia-v1` |

### Decisión de cierre del slice
- Cerrar SOLO cuando todas las filas del slice tengan ✅ en "Pasa actual" Y "Rojo al mutar".
