# Academy LoBueno (Academia IA · Buentipo)

Plataforma interna de capacitación en IA para el equipo de Buentipo / Grupo LoBueno.
La gente aprende haciendo **retos de 30 a 60 minutos**, paso a paso, con instrucciones
muy descriptivas: la mayoría **no es técnica** (marketing, PMs, creativos, comunicaciones,
legal, arquitectura). Ger es el **superadmin**: acompaña, revisa entregas y mide el avance.

**Para qué existe:** escalar la adopción de IA en el grupo y darle a Ger visibilidad real
sobre quién avanza, dónde se traba la gente y qué impacto tiene. El equipo no documenta solo:
la plataforma tiene que medir sin pedirle trabajo extra a nadie.

## Leé primero

| Archivo | Para qué |
|---|---|
| `_specs/academia-ia.md` | **El oráculo**: alcance, slices, invariantes, decisiones pendientes y estado |
| `docs/ux-ui.md` | Sistema visual (grises + naranja), tokens y reglas de UX para no técnicos |
| `docs/retos-contenido.md` | Modelo de contenido: categorías, niveles, áreas, recursos de apoyo |
| `docs/nivelacion.md` | Encuesta de nivelación, scoring y golden set |
| `docs/admin-metricas.md` | Eventos, métricas, panel del superadmin y feedback |
| `docs/hilos/INDEX.md` | Dónde quedó cada hilo de trabajo |
| `docs/plans/2026-11-30-piloto.md` | Plan del piloto (9-dic-2026): línea de corte, tracks y gates |

Al **retomar**: abrí `docs/hilos/INDEX.md`, leé el hilo que toca y **respondé su decisión
pendiente antes de abrir código**.

## Stack

- **Next.js** (App Router) + **TypeScript** en modo estricto
- **Tailwind CSS** con los tokens de `docs/ux-ui.md`; componentes base **shadcn/ui** (Radix) re-tematizados
- **PostgreSQL** + **Drizzle ORM**, migraciones versionadas en `db/migrations/`
- **next-auth v4** (`4.24.15`, sesiones en base de datos, adapter propio sobre Drizzle en `lib/auth/adapter.ts`) con Google OAuth (Google Workspace) + allowlist **por email** en la base. La allowlist
  y los roles no dependen del proveedor: más adelante se suma email y contraseña sin rehacer nada (D2).
- **Contenido de retos en MDX** dentro del repo (`content/retos/`), validado con **Zod** en build
- **Archivos de entregas** en almacenamiento S3 detrás de `lib/storage`: **Amazon S3** en producción, MinIO en local
- **Deploy**: **AWS** (dueño, 2026-12-01; servicios exactos en D16 del spec). n8n sigue en el VPS de Ger
- **Tests**: Vitest (unidad + integración contra Postgres real en Docker), Playwright (e2e),
  axe-core (accesibilidad), lychee (links)

Usá la versión estable vigente de cada paquete al instalar. **No agregues dependencias
fuera de esta lista** sin anotarlo en el hilo y pedir OK.

Aprobadas además (2026-11-30): tooling MDX (`next-mdx-remote` o `@next/mdx` + remark/unified
para validar el cuerpo), cliente S3 (`@aws-sdk/client-s3` + presigner), `lucide-react`, parser
YAML (`yaml`) para el glosario, `@axe-core/playwright`, driver `postgres` (postgres.js) para
Drizzle (OK del dueño 2026-11-30). También las dependencias que traen
de base Next.js y shadcn/ui (Radix, `class-variance-authority`, `clsx`, `tailwind-merge`).

## Comandos

```bash
pnpm db:up          # Postgres (54340; bases academia, academia_test, academia_e2e) y MinIO (API 54341, consola 54342) en Docker; crea el bucket
pnpm storage:init   # crea el bucket privado de capturas si no existe (idempotente; lo corre db:up)
pnpm dev            # entorno local (copia .env.example a .env.local primero)
pnpm test           # Vitest (unidad + integración contra el Postgres de Docker: requiere pnpm db:up)
pnpm build          # build de producción (Playwright lo corre solo)
pnpm test:e2e       # Playwright + axe-core: 1) build de producción SIN login de pruebas (:3101, test:e2e:prod)
                    # 2) app completa con login de prueba (:3100, test:e2e:app, base academia_e2e). Dos builds.
pnpm lint && pnpm typecheck   # typecheck = next typegen + tsc --noEmit
pnpm db:generate    # genera una migración desde db/schema.ts
pnpm db:migrate     # aplica migraciones
pnpm db:seed        # deja a SUPERADMIN_EMAIL como superadmin en la allowlist (idempotente)
pnpm db:seed:demo   # datos FICTICIOS de la demo (solo con MODO_DEMO=1; idempotente)
pnpm db:migrate:prod  # migraciones sin drizzle-kit (el mismo scripts/migrar.ts que corre en la imagen)
docker build -t academia:prod .                                   # imagen de producción (sin login de pruebas)
docker build --build-arg AUTH_TEST_PROVIDER=1 -t academia:demo .  # imagen DEMO (solo para mostrar la plataforma)
infra/aws/desplegar.sh --entorno staging|prod|demo [--plan] [--si] # despliegue en AWS (--plan = solo mostrar; ver docs/deploy-aws.md)
infra/aws/destruir.sh --entorno staging|prod|demo                  # apaga el entorno (conserva bucket y snapshot de RDS)
infra/aws/minimo/desplegar.sh --superadmin <correo> [--modo demo|produccion] [--borrar-datos] [--si]  # UNA EC2 (~20 USD/mes): producción mínima desde 2026-12-14 (docs/deploy-aws.md)
pnpm content:check  # valida retos (I8), links internos (I9) y externos con lychee; CONTENT_CHECK_EXTERNAL=0 salta los externos
```

Si un comando todavía no existe, crealo en el slice que lo necesita y actualizá esta lista.

## Estructura

```
app/
  (participante)/       inicio, catálogo, mapa, reto/[slug], nivelación, perfil
  admin/                panel del superadmin (resumen, personas, retos, avisos, plan, entregas, feedback)
  api/                  endpoints (todos con auth + authz en el servidor)
content/
  retos/                <recorrido>-<orden>-<slug>.mdx
  recursos/muestras/    documentos de ejemplo NO confidenciales para los retos
  glosario.yml          términos con explicación en lenguaje simple
db/                     schema.ts, migrations/
lib/                    auth, progress, unlock, events, storage, nivelacion, content, verificacion, avisos
tests/                  unit/, integration/, e2e/, fixtures/
```

## Reglas de producto (no negociables)

1. **Usuario no técnico primero.** Una acción principal por pantalla. Todo paso tiene su
   "Deberías ver". Ninguna palabra técnica sin explicación (glosario inline).
2. **Los gates viven en el servidor.** Permisos, desbloqueo de retos y acceso a `/admin` se
   validan server-side. El frontend solo refleja el estado.
3. **Toda medición pasa por `lib/events`.** Nada de contadores sueltos. El panel admin se
   calcula desde eventos + tablas de dominio y tiene que poder recalcularse igual.
4. **El copy de la interfaz va en español neutro, con "tú"** (el equipo está en Colombia).
   Nada de voseo en la UI.
5. **Cero datos confidenciales** en ejemplos, seeds, fixtures o retos. Usá `content/recursos/muestras/`.
6. **Accesibilidad AA es parte del "done"**, no un extra.
7. **El progreso de cada persona es privado.** Sin rankings ni comparaciones entre personas.
   Solo el superadmin ve el avance de los demás.

## Roles

| Rol | Puede |
|---|---|
| `participante` | Hacer la nivelación, ver el catálogo, hacer retos desbloqueados, enviar entregas y feedback |
| `superadmin` | Todo lo anterior + panel admin, allowlist, revisión de entregas, desbloqueo manual, export |

Fuera de v1: rol `referente` de área (ver spec 1.b).

<!-- === REGLAS DEL LOOP === -->

## Metodología: loops con oráculo

Este proyecto se desarrolla con loops maker/checker contra el oráculo de `_specs/academia-ia.md`.

1. **Nada va al maker sin pasar por el challenger.** El spec arranca en `draft`: corré el
   subagente `challenger` antes del primer slice. Todo BLOQUEANTE resuelto se vuelve una
   fila nueva de invariantes (Origen `B<n>`); toda DEUDA aceptada va a la sección 1.b con fecha.
2. **El oráculo manda.** Antes de construir un slice, leé sus invariantes. No hay "done" sin
   un invariante que lo defina.
3. **Cierre por mutation.** Un slice se cierra SOLO cuando sus tests (a) pasan con el código
   actual Y (b) **fallan** al inyectar el bug a propósito. Un test que queda verde con el bug
   inyectado no vale nada.
4. **Evidencia, no aserción.** Mostrá el output del comando, el test que corrió y qué devolvió.
   Prohibido cerrar algo diciendo "lo revisé y está ok".
5. **El checker no se autoevalúa.** El subagente que escribe el código no es el que lo valida.
   El `checker` corre en contexto fresco.
6. **Un slice a la vez.** Cerrá antes de abrir. Slices en paralelo solo con worktrees aislados.
7. **Memoria externa.** El estado del loop vive en la sección 6 del spec y en `docs/hilos/`,
   no en la conversación.

### Subagentes (`.claude/agents/`)

| Subagente | Cuándo | Qué hace |
|---|---|---|
| `challenger` | 1 vez por spec, antes de construir | Ataca el spec: busca dónde NO dice nada |
| `maker` | Por slice | Construye contra el spec con tests adversariales |
| `checker` | Por slice, contexto fresco | Mutation dirigido contra los invariantes |

### Modelos por rol (control de costo)

- Challenger y checker: razonamiento → modelo fuerte.
- Maker (código y tests): modelo intermedio.
- Correr tests y linters: modelo liviano.

### Estado por hilo

- `/cierre` al terminar de trabajar: detecta los hilos que se movieron y escribe un
  checkpoint por cada uno.
- `/checkpoint <slug>` cierra un hilo puntual.
- `/postmortem` registra un "funciona pero limitado" que se escapó al challenger.

Cada checkpoint guarda 4 cosas: **dónde quedó**, **decisión pendiente**, **por qué frené**,
**qué se descartó y por qué**. Lo que se hizo ya está en el git log.

<!-- === FIN REGLAS DEL LOOP === -->

## Diseño de referencia

Mockup navegable (Inicio + página de reto): https://claude.ai/artifact/NM62Fufou7yQZN3shRAUg7
Es referencia de **estructura y navegación**. Los colores definitivos son los de `docs/ux-ui.md`.
