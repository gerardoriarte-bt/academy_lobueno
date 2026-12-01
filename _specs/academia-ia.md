# Spec: Academia IA · Buentipo (v1)
branch: claude/feature/academia-ia-v1
fecha: 2026-11-30
estado: aprobado (2026-11-30, después del challenger; B1–B7 → invariantes, B8 → gate de §5, B9 → deuda 1.b)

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
| **B9 · Autorización de tratamiento de datos (Ley 1581)** antes de la nivelación, y procedimiento de supresión | Decisión del dueño (2026-11-30): "por ahora no preocuparnos". **Riesgo aceptado:** los datos del piloto (nivelación, P10, "Me trabé", capturas, actividad) se recolectan sin autorización registrada. Para que sumarla después sea barato, el modelo de `users` deja lugar a `autorizacion_version` y `autorizacion_fecha` (nulos) | Antes de abrir la plataforma fuera del piloto, o antes si legal lo pide |

## 1.c Decisiones

### Tomadas (2026-11-30)

| # | Decisión |
|---|---|
| D1 | **El siguiente reto se desbloquea al enviar la entrega.** La revisión de Ger es asincrónica (aprobar / pedir ajuste) y no frena el avance. |
| D2 | **Login con Google Workspace** (OAuth) + allowlist **por email**, no por dominio, así entran personas de cualquier empresa del grupo. Más adelante se suma registro con email y contraseña (ver 1.b): la capa de auth se diseña desde S1 para que agregar ese método no cambie usuarios, roles ni allowlist. |
| D4 | **Capturas en MinIO** (Coolify), bucket privado, URLs firmadas de vida corta, solo para el dueño y el superadmin. Reglas de archivo en I19. |
| D5 | **Sesiones en base de datos** (no JWT): rol y estado de la allowlist se leen en cada request (I22). |
| D6 | **Zona horaria `America/Bogota`**, semana de lunes a domingo, en todos los KPIs, alertas y "hace N días". |
| D7 | **El superadmin queda fuera de los KPIs y las alertas** (también hace los retos). No existe "re-bloquear" en v1. |
| D8 | Archivos de retos: `content/retos/<recorrido>-<orden>-<slug>.mdx`. El área del usuario sale de P1 de la toma más reciente, mapeada a `lib/content/taxonomia.ts` ("Project management" → `pm`, "Otra" → sin rama: ve solo retos `areas: [todas]`). |
| D10 | **Instalar está permitido desde el nivel 3** (dueño, 2026-12-01), para dar autonomía: siempre a través de Claude Code, sin permisos de administrador y explicando cada comando. Nadie instala nada en el computador de otra persona; los requisitos centrales (cuentas, licencias, usuarios de n8n, equipo de Vercel) los resuelve Ger una vez para todos. En nivel 1 y 2 sigue prohibido instalar. |
| D11 | **Un repositorio o herramienta que recomienda un reto ya pasó por la aprobación de Ger** (dueño, 2026-12-01): la plataforma no agrega bloqueos ni avisos extra por instalarlo. |
| D12 | **Varias categorías por reto y rutas de nivel 3** (dueño, 2026-12-01): `categorias` es una lista (1 a 3) y el catálogo filtra por cualquiera de ellas. Los retos de nivel 3 se agrupan en **rutas** (`recorrido: ruta` + `ruta: <id>`, p. ej. `creativa`), con `orden` y desbloqueo dentro de cada ruta; las rutas se abren al terminar el tronco común. Opcional `requiere_equipo` (p. ej. `mac-apple`) para mostrar el requisito; filtrar por equipo queda para después. Se implementa en S2b. |

### Pendientes (resolver antes del slice indicado)

| # | Decisión | Recomendación por defecto | Antes de |
|---|---|---|---|
| D3 | ¿El feedback puede ser anónimo? | Sí, opcional en cada envío, sin ningún vínculo con la persona (I14). "Me trabé" nunca es anónimo: Ger necesita saber a quién ayudar. | S7 |
| D9 | ¿Dónde van los backups diarios de Postgres y MinIO, fuera del VPS? (B8) | Backups programados de Coolify a un S3 externo (R2 o Backblaze) | **Ya no bloquea el piloto** (dueño, 2026-12-01: "lo resolvemos cuando empiecen a usarlo"); deuda a resolver con el uso real |

## 2. Slices

Ordenados por severidad × probabilidad de bug. Plan y fechas: `docs/plans/2026-11-30-piloto.md`.

0. **V0 · Capa visual** — ✅ hecho (2026-11-30): tokens, componentes y pantallas con datos mock.
   Cubre la parte visual de I15/I16; S1 la conecta a datos reales.
1. **S1 · Acceso, base y eventos** — Auth con allowlist y sesiones en BD (D5), roles, seed del
   superadmin, protección de `/admin`, **`lib/events`** (B1). Invariantes: I1, I2, I13, I15, I16, I17, I22, I23, I24, I25.
2. **S2 · Contenido y catálogo** — Schema de retos (Zod), `content:check`, catálogo con filtros
   por categoría, nivel y área, estados de tarjeta. Invariantes: I8, I9.
3. **S3 · Reto y progreso** — Página de reto, pasos desplegables, marcar hecho, recursos de
   apoyo, desbloqueo secuencial, desbloqueo manual, "Me trabé" (evento + vista en Personas).
   Invariantes: I4, I5, I6, I7, I17, I21.
4. **S4 · Entregas y revisión** — Subida de captura a MinIO (D4), cola de revisión, aprobar /
   pedir ajuste, reenvío. Invariantes: I3, I5, I19, I20.
5. **S5 · Nivelación** — Encuesta, scoring versionado, línea base inmutable con respuestas
   crudas. **Piloto: solo toma 1**; re-tomas y recomendación de ruta después. Invariantes: I3, I10, I11, I18.
6. **S6 · Panel superadmin** — **Piloto: Personas (con "Me trabé"), Entregas y Acceso.**
   Después: KPIs, vista por reto, alertas, export. Invariantes: I12.
7. **S7 · Feedback** — Después del piloto: rating al terminar un reto, comentario global,
   uso real a los 7 días, bandeja admin. ("Me trabé" se adelantó a S3.) Invariantes: I3, I14.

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
| I17 | Toda acción del catálogo de eventos que existe en producción emite su evento desde el día en que existe la acción. La `idempotency_key` sale de la acción del cliente (UUID por intento), no de `(user, paso)`, así marcar → desmarcar → marcar son 3 eventos y un reintento del mismo intento es 1. | El endpoint de marcar paso guarda el progreso pero no llama a `lib/events` | alto | B1 |
| I18 | Toda toma de nivelación guarda las respuestas crudas, `cuestionario_version` y `scoring_version`. El Δ entre tomas se calcula recalculando ambas con el mismo `scoring_version`. Un borrador a medias no es una toma; el gate de toma 1 es server-side. | Se guarda solo `nivel`; al cambiar un umbral, el Δ de una persona sin cambios reales sale ≠ 0 | alto | B2 |
| I19 | Una entrega `imagen` acepta solo png/jpg/webp ≤ 5 MB (validado por contenido, no por extensión), se le borran los metadatos EXIF y se sirve solo con URL firmada de vida corta a su dueño y al superadmin. Una entrega `link` acepta solo `https://` y se renderiza con `rel="noopener noreferrer"`. Texto de usuario siempre escapado. | Se acepta `javascript:alert(1)`; una captura con GPS en EXIF se sirve desde un bucket público | crítico | B3 |
| I20 | Estados de entrega: `enviada → aprobada` o `enviada → ajuste_pedido`; un reenvío crea una entrega **nueva** vinculada a la anterior, sin alterar la original, su comentario ni el desbloqueo. Los KPIs cuentan personas distintas. | Un unique `(user, reto)` rechaza el reenvío, o un update pisa el comentario de Ger | alto | B4 |
| I21 | Todo "Me trabé" aparece en el panel (Personas) con persona, reto, paso, motivo y hora en menos de 1 minuto, y nunca es anónimo. | Se guarda sin `paso_id`, o la vista filtra los `user_id` nulos | alto | B5 |
| I22 | Desactivar un email o cambiarle el rol tiene efecto en la siguiente request del servidor. El email se compara en minúsculas y sin espacios; se exige `email_verified`; no se enlazan cuentas automáticamente por email. | El rol se lee de un JWT: un participante degradado sigue entrando a `/admin` | crítico | B6 |
| I23 | Siempre existe al menos un superadmin activo. El primero sale de `SUPERADMIN_EMAIL` en el seed. | El endpoint de cambio de rol deja degradar o desactivar al último superadmin | alto | B7 |
| I24 | Una cuenta de un proveedor (Google hoy) solo se enlaza al usuario cuyo email coincide con el email verificado del perfil. Iniciar sesión con otra cuenta en un navegador donde ya hay sesión abierta **nunca** enlaza esa cuenta al usuario de la sesión. El gate usa siempre el email del perfil actual, no el de la fila guardada. **Defensa estructural (3ª corrida del checker):** un usuario tiene como máximo una cuenta por proveedor (unique `(user_id, provider)` en la base) y `linkAccount` solo enlaza a un usuario sin cuentas de ese proveedor, sin importar qué cookies lleguen. | next-auth v4 llama `linkAccount` con el `userId` de la sesión abierta: Bea entra en el equipo de Ger y queda como superadmin | crítico | checker S1 |
| I25 | La cookie de sesión sale con `HttpOnly`, `SameSite=Lax` y, en producción, `Secure` (con prefijo `__Secure-`). Lo mismo para cualquier cookie que cree la app. | `httpOnly: false` o `secure: false` en la config de cookies y ningún test lo nota | alto | checker S1 |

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
- **I15/I16**: cambiar un token a `#F97316` para texto → axe-core en CI debe fallar. **Siempre con
  build limpio** (`rm -rf .next`): la caché de Turbopack sirve CSS viejo y da falsos verdes.
- **I7**: hacer que el desbloqueo espere la aprobación → el test "abre el N+1 tras enviar" debe ponerse rojo.
- **I8**: un reto sin `<DeberiasVer>` en un paso → `pnpm content:check` debe fallar.
- **I9**: un link interno a un archivo inexistente → `content:check` debe fallar.
- **I13**: usar la hora que manda el cliente → test con reloj del cliente manipulado debe fallar.
- **I17**: borrar la llamada a `lib/events` en marcar paso → el test que cuenta eventos debe ponerse rojo.
- **I18**: guardar solo `nivel` (sin respuestas ni versiones) → el test de Δ con umbral cambiado debe ponerse rojo.
- **I19**: aceptar `javascript:` o no borrar EXIF → tests con un link malicioso y una imagen con GPS deben fallar.
- **I20**: unique `(user, reto)` en entregas → el test de reenvío tras ajuste debe ponerse rojo.
- **I21**: guardar "Me trabé" sin `paso_id` → el test de la vista Personas debe ponerse rojo.
- **I22**: leer el rol de la sesión cacheada → degradar a un admin y pedir `/admin` debe dar 403 en el test.
- **I23**: quitar el chequeo del último superadmin → el test que lo degrada debe ponerse rojo.
- **I24**: permitir `linkAccount` con sesión abierta y email distinto → el flujo "Bea entra con Ger logueado" debe ponerse rojo (fila nueva en `accounts` para Ger).
- **I25**: `httpOnly: false` o `secure: false` en las cookies → el test que lee el `Set-Cookie` del build de producción debe ponerse rojo.

## 4. Condición de corte por slice

Un slice se cierra SOLO cuando sus tests:
1. pasan con el código actual, Y
2. fallan al inyectar el bug a propósito (mutation).

## 5. Evidencia requerida

- Output crudo de Vitest/Playwright con y sin la mutación.
- Reporte de axe-core sin violaciones serias en las vistas del slice.
- `pnpm content:check` en verde (S2 en adelante).
- Para S6: captura del panel + la query que recalcula cada KPI desde eventos.
- **Gate del piloto (B8):** backup diario de Postgres y MinIO fuera del VPS (destino: D9) y **una
  restauración probada** en una base limpia, con el output del restore y un conteo de filas que
  coincida. Sin esto no se lanza.

## 6. State (memoria externa del loop)

| Inv | Test | Pasa actual | Rojo al mutar | Cerrado |
|---|---|---|---|---|
| I1 | `tests/integration/acceso.test.ts` + `auth-config.test.ts` (config real y flujo OAuth contra el handler) + `test-login.test.ts` + `tests/e2e/acceso.spec.ts` «I1» + `tests/e2e-prod/produccion.spec.ts`. Checker 2026-11-30 (3ª corrida): mueren gate apagado en `callbacks.ts` (8 rojos), `profile?.email_verified !== false` (2 rojos: m07 en acceso y en el flujo OAuth; el sobreviviente de la 2ª ya está cubierto), gate sin `activo` (3 rojos) y `createUser` sin barrera (1 rojo) | ✅ | ✅ | ✅ |
| I2 | `tests/integration/admin-guard.test.ts` (proxy, cada `page.tsx`, cada `/api/admin/*`, server actions) + `admin-layout.test.ts` + e2e «I2». Checker 2026-11-30 (3ª corrida): mueren guard sin comparar rol (10 rojos), `exigirSuperadminEnApi` deja pasar al «prohibido» (1 rojo) y proxy que deja pasar `/admin` sin mirar la decisión (2 rojos) + `dal-cookies.test.ts` «I2 · requireSuperadmin / SoloSuperadmin leen la sesión con tokensCandidatos». Checker 2026-12-01 (6ª corrida, HEAD ffc9e4c, base propia `academia_chk24`, borrada): `vitest run` 13 archivos / **125/125 verdes** antes y después (`git status` limpio tras cada mutación). Mueren las 3 vivas de la 5ª corrida de I24: `tokenActual` con primera cookie por nombre exacto (**D1: 2 rojos**, (a) troceado y (b) basura delante), primera cookie `*session-token*` sin verificar (**D2: 2 rojos**), `tokenDeSesionActiva` con el primer candidato sin verificar (**T1: 1 rojo**, (b)). Variantes propias: `tokenActual` con primer candidato sin verificar (1 rojo), con el último candidato (1 rojo), solo el SessionStore del nombre configurado (1 rojo), solo `get` exacto del nombre configurado (2 rojos), `requireSuperadmin` vía `getServerSession` en vez de `tokenActual` (10 rojos), `tokenDeSesionActiva` sin juntar trozos (2 rojos: proxy y DAL), sin la variante `__Secure-` (1 rojo). **Sobrevive 1, sin efecto sobre I2:** `tokenDeSesionActiva` recorriendo los candidatos en orden inverso (125/125). Probe temporal (borrado): con sesión activa de participante en `next-auth.session-token` y de superadmin en `__Secure-next-auth.session-token`, elige la del superadmin en vez de la que ve next-auth. No da acceso a nadie que no tenga ya un token de superadmin válido en la request, así que no es un participante entrando a /admin; queda como test opcional de consistencia (dos sesiones activas → gana la del nombre configurado). **Veredicto: CERRAR I2** | ✅ | ✅ | ✅ |
| I3 | | ⬜ | ⬜ | ⬜ |
| I4 | `tests/integration/api-retos.test.ts` «I4» (4 endpoints) + `personas.test.ts` «I4 · la PÁGINA…» + `desbloqueo.test.ts` + e2e `reto-progreso.spec.ts` «I4». Checker S3 2026-12-01 (HEAD 5282137, bases propias `academia_chk3`/`academia_e2e_chk3`, borradas): `vitest run` 17 archivos / **189/189 verdes** antes y después; e2e app **52/52** (axe incluido); `git status` limpio tras cada una de las 45 mutaciones. **Mueren:** mutación del spec, gate de la página fuera (Vitest 1 rojo; e2e 2 rojos: «I4» y «I7 · Ger desbloquea», `toBeVisible() failed`); gate de `exigirRetoAbierto` fuera (8 rojos); gate fuera SOLO en entrega / me-trabe / eventos (1 rojo c/u) y en pasos (5 rojos); borrador abre (3 rojos). Sonda en build de producción: HTML (34,6 KB) y RSC (21,1 KB) del reto 2 bloqueado **sin** títulos de pasos, cuerpo MDX, «para qué sirve» ni instrucción de entrega (control con el reto 1: 14/14 títulos); shell PPR de `.next/server/app/reto/` y `.next/static` sin contenido; API 403 en entrega/me-trabe/eventos. La página responde 200 con aviso: cumple I4 (no se abre el contenido). **Sobrevive 1:** bypass del superadmin en `exigirRetoAbierto` (`usuario.rol === "superadmin"` deja pasar un bloqueado): 189/189. Hoy el código no tiene bypass, pero ningún test lo fija. Falta: superadmin sin desbloqueo manual → 403 en la API y aviso en la página del reto 2. **Checker S3, 2ª corrida (2026-12-01, HEAD d66be84, bases `academia_chk3b`/`academia_e2e_chk3b`, borradas):** el maker agregó «el superadmin SIN desbloqueo manual también recibe 403» (×4 endpoints, `api-retos.test.ts`) y «un SUPERADMIN… ve «Este reto todavía está bloqueado»» (`personas.test.ts`). `vitest run` **196/196** verdes; e2e prod **5/5** y app **52/52** (axe incluido); `content:check`, `typecheck` y `lint` OK; `git status` limpio tras cada mutación. **Mueren:** bypass del superadmin en `exigirRetoAbierto` (4 rojos, la sobreviviente de la 1ª corrida), bypass en la página (1 rojo), bypass solo cuando está bloqueado en la página (1), bypass en API y página juntos (5), bypass SOLO en pasos / entrega / me-trabe / eventos (1 rojo cada uno). Se repitieron sobre el HEAD nuevo el gate de la página fuera (3 rojos) y el gate de la API fuera (13). Contacto movido a `CONTACTO_ACCESO_EMAIL`: no toca el gate. Mueren correo fijo en `correoContacto()` (2 rojos) y 403 sin correo (1). Ningún correo real en archivos versionados: solo `@academia.test`, `ger@example.com` en `.env.example`, `talento@cafeaurora.example` en las muestras y `nombre@empresa.com` como formato en un mensaje. **Veredicto: CERRAR I4** | ✅ | ✅ | ✅ |
| I5 | `tests/integration/progreso.test.ts` «I5» + `api-retos.test.ts` «I5» + `desbloqueo.test.ts` «I5 · enviar la entrega…». Checker S3 2026-12-01 (HEAD 5282137, bases propias `academia_chk3`/`academia_e2e_chk3`, borradas): `vitest run` 17 archivos / **189/189 verdes** antes y después; e2e app **52/52** (axe incluido); `git status` limpio tras cada una de las 45 mutaciones. **Mueren:** mutación del spec, unique `(user, reto, paso)` borrado en la base + `onConflictDoNothing()` sin target (3 rojos, entre ellos «3 requests PARALELOS… 1 fila»); sin `onConflictDoNothing` en pasos (2 rojos); sin el chequeo `yaAplicado` del intento (1 rojo); índice parcial `entregas_una_enviada_por_reto` borrado (2 rojos: 3 envíos paralelos con intentos distintos); me-trabe sin `onConflictDoNothing` (1 rojo); desbloqueo manual sin `onConflictDoNothing` (1 rojo). **Sobreviven 2, equivalentes en S3:** quitar el chequeo de `ultima` en `enviarEntrega` y limitarlo a `estado = 'enviada'` (189/189): el índice parcial frena el duplicado mientras la entrega está `enviada`, y `aprobada` no se alcanza en S3 (nadie aprueba). En S4 sí: pestaña vieja que envía tras la aprobación crearía una 2.ª entrega. Pasa a S4: test «entrega aprobada + envío de otra pestaña → 0 filas nuevas». **Veredicto: CERRAR I5 (alcance S3)** | ✅ | ✅ | ✅ |
| I6 | `tests/integration/progreso.test.ts` «I6» + `personas.test.ts`. Checker S3 2026-12-01 (HEAD 5282137, bases propias `academia_chk3`/`academia_e2e_chk3`, borradas): `vitest run` 17 archivos / **189/189 verdes** antes y después; e2e app **52/52** (axe incluido); `git status` limpio tras cada una de las 45 mutaciones. **Mueren:** mutación del spec, progreso guardado y leído por índice (5 rojos: «se guarda el ID…», «reordenar…», «agregar un paso al principio…» y 2 de Personas); `pasosHechos` en el orden guardado en vez del orden actual del reto (2 rojos). Sin sobrevivientes. Nota: `cargarDatos` indexa por `reto_slug` y `calcularEstados` busca por `reto.id`; hoy es lo mismo porque `content:check` exige id = slug del archivo, pero renombrar un archivo cambiaría el id (deuda). **Veredicto: CERRAR I6** | ✅ | ✅ | ✅ |
| I7 | `tests/integration/desbloqueo.test.ts` «I4 / I7» e «I7» + `api-retos.test.ts` + `personas.test.ts` «I7 · desbloqueo manual desde Personas» + e2e «I7 · Ger desbloquea». Checker S3 2026-12-01 (HEAD 5282137, bases propias `academia_chk3`/`academia_e2e_chk3`, borradas): `vitest run` 17 archivos / **189/189 verdes** antes y después; e2e app **52/52** (axe incluido); `git status` limpio tras cada una de las 45 mutaciones. **Mueren:** mutación del spec, desbloqueo que espera `aprobada` (7 rojos, entre ellos «al enviar la entrega de r1 (sin esperar a Ger), se abre»); ajuste que re-bloquea (1 rojo); ignorar el orden (15 rojos); pasos hechos abren el siguiente (2 rojos); entregas de cualquiera abren (2 rojos); desbloqueo manual ignorado (3 rojos); desbloqueo sin evento `desbloqueo_manual` (3 rojos); server action con `requireUsuario` en vez de `requireSuperadmin` (2 rojos). Sin sobrevivientes propios de I7 (el bypass del superadmin se cuenta en I4). **Veredicto: CERRAR I7** | ✅ | ✅ | ✅ |
| I8 | | ⬜ | ⬜ | ⬜ |
| I9 | | ⬜ | ⬜ | ⬜ |
| I10 | | ⬜ | ⬜ | ⬜ |
| I11 | | ⬜ | ⬜ | ⬜ |
| I12 | | ⬜ | ⬜ | ⬜ |
| I13 | `tests/integration/eventos.test.ts` + e2e «I13». Solo `login` y `lib/events` en S1. Checker 2026-11-30 (3ª corrida): mueren `createdAt` del cliente pasado al insert (1 rojo), sin `onConflictDoNothing` (2 rojos) y `userId: null` en el insert (1 rojo) | ✅ | ✅ | ✅ |
| I14 | | ⬜ | ⬜ | ⬜ |
| I15 | `tests/e2e/pantallas.spec.ts` (axe a 375/1280) + `tests/e2e/acceso.spec.ts` (axe en 403 y en Acceso). Checker 2026-11-30 (3ª corrida, build limpio): muere `--color-neutral-700: #f97316` (23 rojos; los axe en 1–2 s). Ojo: en esa corrida varios tests se colgaron 15,4 min por un problema del entorno, no del código | ✅ | ✅ | ✅ |
| I16 | `tests/e2e/pantallas.spec.ts` + `acceso.spec.ts` «I16 · ingreso con teclado» y «e77 · Salir con teclado». Checker 2026-11-30 (3ª corrida): muere `tabIndex={-1}` en «Salir» (e77: `toBeFocused() failed`; el sobreviviente de la 2ª ya está cubierto) | ✅ | ✅ | ✅ |
| I17 | `tests/integration/eventos.test.ts`. Solo `login` y `lib/events` en S1. Checker 2026-11-30 (3ª corrida): mueren quitar `registrarEvento` de `createSession` (4 rojos), clave aleatoria por llamada (2 rojos) y clave `login:${userId}` (2 rojos). **S3:** + `progreso.test.ts` «I17» + `api-retos.test.ts` «I5 / I6 / I17» e «I17 · eventos de uso…». Checker S3 2026-12-01 (HEAD 5282137, bases propias `academia_chk3`/`academia_e2e_chk3`, borradas): `vitest run` 17 archivos / **189/189 verdes** antes y después; e2e app **52/52** (axe incluido); `git status` limpio tras cada una de las 45 mutaciones. Mueren: mutación del spec, `registrarEvento` fuera de `marcarPaso` (10 rojos); clave `(user, paso)` (2 rojos: marcar → desmarcar → marcar); evento aunque no cambie nada (4 rojos); sin evento en entrega (3), en me-trabe (2); clave aleatoria en `/eventos` (1); `/eventos` acepta cualquier tipo (1). Sobrevive 1, equivalente: clave aleatoria en `entrega_enviada` (189/189), porque el evento solo sale si entra la fila, y el unique de `intento` ya lo frena. **Veredicto S3: CERRAR I17** | ✅ | ✅ | ✅ |
| I18 | | ⬜ | ⬜ | ⬜ |
| I19 | | ⬜ | ⬜ | ⬜ |
| I20 | | ⬜ | ⬜ | ⬜ |
| I21 | `tests/integration/api-retos.test.ts` «I21» + `personas.test.ts` «I21» + e2e «I21 · Me trabé…». Checker S3 2026-12-01 (HEAD 5282137, bases propias `academia_chk3`/`academia_e2e_chk3`, borradas): `vitest run` 17 archivos / **189/189 verdes** antes y después; e2e app **52/52** (axe incluido); `git status` limpio tras cada una de las 45 mutaciones. **Mueren:** mutación del spec, `paso_id` vacío (3 rojos) y `paso_id` NULL con el NOT NULL quitado en la base (3 rojos); `user_id` NULL con el NOT NULL quitado (5 rojos); `userId` tomado del cuerpo (1 rojo: «no se puede avisar en nombre de otra»); vista que filtra personas sin nombre (1 rojo); sin motivo (2), sin paso (2), orden ascendente (1), último «Me trabé» de la persona en blanco (2); sin validar el paso (1). Sin sobrevivientes. **Deuda (no bloquea):** la lista de la página tiene `limite: 30`; con más de 30 avisos, los viejos solo quedan si son el último de su persona. Decidir en S6 si hace falta historial o paginación. **Veredicto: CERRAR I21** | ✅ | ✅ | ✅ |
| I22 | `tests/integration/acceso.test.ts` «I22» + `sesion-rol.test.ts` + `auth-config.test.ts` + e2e «I22». Checker 2026-11-30 (3ª corrida): mueren rol desde `users.rol` (2 rojos), sesión sin `allowlist.activo` (2 rojos), email sin minúsculas (11 rojos), `allowDangerousEmailAccountLinking: true` (1 rojo) y sesión sin vencimiento (1 rojo). El hueco de enlace con sesión abierta pasa a I24 | ✅ | ✅ | ✅ |
| I23 | `tests/integration/superadmin.test.ts`. Checker 2026-11-30 (3ª corrida): mueren quitar el chequeo del último superadmin (5 rojos), `n < 1` en vez de `n <= 1` (5 rojos) y quitar el bloque de respaldo del seed (2 rojos m53; el sobreviviente de la 2ª ya está cubierto) | ✅ | ✅ | ✅ |
| I24 | `auth-config.test.ts` «I24 · enlace de cuentas con sesión abierta» (caminos (a)/(b) incl. troceado en `.2`/`.0`/`.1`, «estructural SOLA», «lectura SOLA», id_token, «linkAccount EN PARALELO», regresiones) + `tests/unit/sesion.test.ts` (tokensCandidatos) + `admin-guard.test.ts` «I24 · proxy y guard leen la sesión…» + `acceso.test.ts` «I24 · el gate usa el email del PERFIL» + e2e «I24 · /ingresar muestra copy claro». Checker 2026-12-01 (5ª corrida, HEAD 4e03ec4, base propia `academia_chk24`): `vitest run` 12 archivos / **122/122 verdes** antes y después de revertir (`git status` limpio tras cada mutación). **Mueren:** mutación del spec (callback + chequeos de `linkAccount` + unique fuera: **10 rojos**, entre ellos «Ger con sesión abierta y Bea entra con SU Google»); solo el callback fuera (7 rojos); capa 1 fuera (3 rojos); sin unique solo (1 rojo); sin chequeo de id_token (1 rojo); comparación sin normalizar (1 rojo). Las 2 vivas de la 4ª corrida **mueren ahora**: `.onConflictDoNothing()` sin target (1 rojo: «linkAccount EN PARALELO»), y además target `(user_id, provider)` (1 rojo) y `try/catch` que traga el error del insert (1 rojo); `tokensCandidatos` sin unir trozos `.N` (5 rojos), SessionStore sin ordenar (6 rojos), orden léxico (1 rojo: «`.10` después de `.2`»), solo el nombre configurado (2 rojos). Proxy y API con «primera cookie de sesión» (2 rojos c/u); `tokenActual` → null (7 rojos). Chequeo `previa` de `linkAccount` fuera CON el unique quitado: 2 rojos (filtrado, para que «lectura SOLA» no restaure el unique). **Sobreviven, sin efecto sobre el enlace:** (1) `tokenActual` de `lib/auth/dal.ts` con «primera cookie por nombre exacto» o «primera cookie *session-token* sin verificar», y `tokenDeSesionActiva` devolviendo el primer candidato sin verificar: 122/122 verdes. Probe temporal (borrado) con `requireSuperadmin()`: sesión del superadmin troceada en `.2`/`.0`/`.1` o con `next-auth.session-token=basura` antes de la real `__Secure-` → `NEXT_REDIRECT;replace;/ingresar;307` con la mutación, OK sin ella. Es disponibilidad del gate de /admin (I2), no enlace: falta un test de `requireSuperadmin`/`SoloSuperadmin` con esas cookies. (2) Equivalentes respecto de lo que lee next-auth: callback que solo revisa el 1.er candidato (= el valor del SessionStore con el nombre configurado, que `valorSessionStore replica el SessionStore REAL` fija), sin valores sueltos o con nombre exacto, y quitar el chequeo `previa` mientras exista el unique (mismo `error=Callback`). (3) `cookies()` envuelto en try/catch que devuelve `[]` (fail-open): no alcanzable en un route handler; sin test. Caminos de enlace buscados sin éxito: usuario sin cuenta (lo frenan callback + id_token), carrera de `linkAccount` (unique + test en paralelo), sesión ajena troceada/desordenada/con basura (callback). Sin dependencias nuevas; typecheck OK. **Veredicto: CERRAR I24**; el hueco del DAL pasa a I2 | ✅ | ✅ | ✅ |
| I25 | `auth-config.test.ts` «I25» (dev y `NODE_ENV=production` simulado) + `tests/e2e-prod/produccion.spec.ts` «I25» (build de producción real) + `tests/e2e/acceso.spec.ts` «I25 · cookie del login de prueba». Checker 2026-11-30 (3ª corrida): mueren `httpOnly: false` (Vitest 2 rojos + e2e-prod), `secure: false` (Vitest + e2e-prod), `sameSite: "none"` (Vitest 2 rojos), quitar `cookies:` de `authOptions` (Vitest + e2e-prod), `enProduccion()` leyendo `APP_ENV` (Vitest), `enProduccion()` con `process.env.NODE_ENV` literal (inlineado: Vitest y e2e-prod verdes, pero e2e:app 8 rojos porque el build sale con cookies `__Secure-`; no debilita producción) y `httpOnly: false` en `/api/test-login` (e2e 1 rojo) | ✅ | ✅ | ✅ |

**S1 cerrado (checker 2026-12-01, 6ª corrida):** sus 10 invariantes (I1, I2, I13, I15, I16, I17, I22, I23, I24, I25) tienen ✅ en Pasa actual, Rojo al mutar y Cerrado. I2 e I24 se revalidaron en las corridas 5ª y 6ª; el resto viene de la 3ª.

**S3 cerrado (checker 2026-12-01, 2ª corrida, HEAD d66be84):** sus 6 invariantes (I4, I5, I6, I7, I17, I21) tienen ✅ en Pasa actual, Rojo al mutar y Cerrado. En la 1ª corrida quedó vivo el bypass del superadmin en I4; en la 2ª muere en la API, en la página y en cada endpoint por separado. Pendientes que no bloquean: configurar `CONTACTO_ACCESO_EMAIL` en producción antes del piloto (sin la variable, la interfaz dice «avísale a Ger» sin correo). El reto 2 es de tipo `imagen` y responde 501 hasta S4, así que en el piloto nadie lo puede entregar. `/eventos` acepta `reto_abierto`/`ayuda_abierta` ilimitados (un UUID nuevo por llamada) y un `recursoUrl` arbitrario: solo de la propia persona y solo en retos abiertos.

### Hallazgos del challenger
Corrida 2026-11-30 (incluye la línea de corte del piloto del 9-dic). Estado: **resueltos** —
B1–B7 → I17–I23; B3 + D4 → MinIO; B8 → gate de §5 (destino D9 pendiente); B9 → deuda 1.b por
decisión del dueño; M1–M5 → D5–D8, I18, I17 y mutaciones de §3. E1–E7: propuestas, pendientes de OK (hilo).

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
