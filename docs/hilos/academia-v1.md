# Hilo: academia-v1
actualizado: 2026-11-30

## Dónde quedó
- Spec v1 en borrador (`_specs/academia-ia.md`) con 7 slices y 16 invariantes. Guías de UX/UI,
  contenido, nivelación y panel admin escritas. No hay código todavía.
- D1 y D2 resueltas: desbloqueo al enviar la entrega; login con Google Workspace + allowlist
  por email, preparado para sumar email y contraseña después.
- **Plan aprobado** para el piloto del **mié 9-dic-2026**: `docs/plans/2026-11-30-piloto.md`.
  Línea de corte: S1–S4 + nivelación toma 1 + admin mínimo (Personas, Entregas, Acceso) +
  "Me trabé" el día 1; S6 completo, S7, tomas 2/3 y ramas después.
- F0 hecho: repo git en `claude/feature/academia-ia-v1`; subagentes (`.claude/agents/`) y
  comandos (`.claude/commands/`) creados; dependencias extra aprobadas (anotadas en `CLAUDE.md`).
- Challenger corrido: 9 BLOQUEANTES (B1–B9), 7 DEUDAS (E1–E7) y 5 MENORES (M1–M5), resumidos
  en el spec §6. Todavía **no** se volvieron invariantes: el spec sigue en `draft`.
- **V0 · Capa visual hecha** por decisión del dueño ("dejemos listo lo visual y luego
  resolvemos lo demás"): tokens cerrados a `docs/ux-ui.md`, componentes, pantallas Inicio,
  Catálogo, Reto, Nivelación y admin Personas/Entregas con datos mock (`lib/fixtures/`), sin
  auth, BD ni eventos. lint, typecheck, 6 unit y 20 e2e (axe a 375/1280, teclado) en verde.
  Mutation de I15 (texto `neutral-700` → `#F97316`): 16 rojos, restaurado → 20 verdes.
  Marcadores `TODO(S1-backend|S3|S4|S7)` y `PLACEHOLDER(S5)` donde va lo real.
- **Trampa encontrada:** la caché de Turbopack no invalida `globals.css`; sirvió CSS viejo y
  dio un falso verde con la mutación aplicada. `playwright.config.ts` ahora hace `rm -rf .next`
  antes del build. El checker tiene que construir limpio en cada mutación.

### Detalle de DEUDA y MENOR del challenger (pendiente de aceptar)
- E1 toma 2 fuera del corte → ofrecerla en el siguiente ingreso con `dias_desde_tronco`; "obligatoria" bloquea solo ramas.
- E2 rating de cierre y uso real perdidos en el piloto → rating retroactivo marcado `retroactivo=true`.
- E3 sin ramas el día 1 → estado vacío "Las prácticas de tu área se abren pronto"; área "Otra" ve solo retos `todas`.
- E4 retos sin publicar → estado "Próximamente" que no rompe I7.
- E5 I9 reescrito: internos en build; externos con lychee programado.
- E6 anonimato con N chico → fecha truncada al día, sin evento con hora exacta, mostrar con ≥ 3.
- E7 desbloqueos guardados como hechos; "un desbloqueo no se revierte por cambios de contenido".
- M1 nombre de archivo `<recorrido>-<orden>-<slug>.mdx`; P1 mapeada a la taxonomía.
- M2 sesión = la de Auth.js; `idempotency_key` por acción del cliente; zona `America/Bogota`, semana lun–dom.
- M3 mutaciones faltantes para I7, I8, I9 e I13.
- M4 excluir al superadmin de los KPIs; sin "re-bloquear" en v1.
- M5 gate de toma 1 server-side; borrador parcial que no es toma.

- **Bloqueantes resueltos (2026-11-30)**, spec en `aprobado`: B1, B4, B5, B6 y B7 aceptados
  tal cual → I17, I20–I23; B2 → I18; B3 + D4 → MinIO, I19; B8 → gate del piloto en §5
  (destino D9 lo decide Ger); B9 → deuda 1.b ("por ahora no preocuparnos"). Las menores M1–M5
  entraron como D5–D8 y mutaciones nuevas en §3.
- Repo en GitHub: `gerardoriarte-bt/academy_lobueno`, rama `claude/feature/academia-ia-v1`.
- **S1 en curso, NO CERRADO** (2 corridas del checker). Cambio de next-auth v5 beta a **v4.24.15**
  por OK explícito del dueño ("usa la más estable", 2026-11-30); adapter propio sobre Drizzle.
  Driver `postgres` aprobado por el dueño. 2ª corrida: hueco crítico de enlace de cuentas OAuth
  con sesión abierta → nuevos I24 (enlace de cuentas) e I25 (atributos de cookie), origen checker.
  3ª corrida: 9 de 10 cerrados; I24 se saltaba por variantes de cookie → 4ª vuelta del maker con
  defensa estructural (unique `(user_id, provider)` + `linkAccount` restringido).
- **Prioridad del dueño (2026-11-30): "poder mostrar la plataforma como funciona, luego nos
  aseguramos del resto".** S2 arrancó en paralelo en un worktree aislado (base `737e8b7`), con
  contenido real (retos 1 y 2 en MDX como borrador para Ger). **Deuda:** el checker de S2 corre
  después del merge, no antes.
- **S1 + S2 mergeados** (`b7f37bb`): lint, typecheck, 114 tests, content:check, e2e 5 prod + 47 app.
  **Demo local andando:** `pnpm db:up && pnpm db:migrate && pnpm db:seed && pnpm dev`, ingreso de
  prueba con el `SUPERADMIN_EMAIL` de `.env.local`.
- I24 (4ª corrida del checker): sin caminos de explotación; **NO CERRADO** por 2 mutaciones sin
  test (`onConflictDoNothing` sin target en carrera; trozos `.N` sin unir). Además el proxy y el
  guard leen la primera cookie (mismo patrón; no explotable sin el token).

## Decisión pendiente
- **Arrancar S1 · Acceso, base y eventos** (maker → checker). Necesita de Ger: cliente OAuth
  de Google Workspace y Postgres local/staging. Para desarrollo alcanza Postgres en Docker.
- D9: destino de los backups (gate del piloto: sin restauración probada no se lanza).
- OK a las deudas E1–E7 del challenger (arriba) — no bloquean S1.
- D3 (feedback anónimo) antes de S7 completo (~14-dic).
- Track de contenido: fecha para validar la nivelación con 3 personas; retos 1 y 2 publicados el 9-dic.

## Por qué frené
- Spec aprobado; S1 listo para arrancar.

## Descartado y por qué
- **Desbloquear al aprobar Ger:** convierte al superadmin en cuello de botella de 15 personas.
- **Email y contraseña en v1:** todo el grupo usa Workspace; queda como deuda en spec 1.b.
- **Rankings, puntos y medallas:** desmotivan a perfiles no técnicos y exponen a quien va más lento.
- **Editor web de retos:** Ger escribe MDX; un CMS es otro proyecto.
- **Ejecutar IA dentro de la plataforma:** los retos se hacen en Gemini y n8n; evita costos y
  manejo de datos sensibles en la plataforma.
- **Voseo en la interfaz:** el equipo está en Colombia; se usa español neutro con tú.
- **Los 7 slices completos para el 9-dic:** no entran en 8 días hábiles con cierre por mutation.
  Se recorta por "¿perderlo es irreversible?", no por facilidad.
- **Recortar gates de seguridad o el mutation para llegar al 9-dic:** si S4 no cierra el lun 7,
  se mueve el piloto al lun 14.
