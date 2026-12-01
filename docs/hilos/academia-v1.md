# Hilo: academia-v1
actualizado: 2026-12-01

## Dónde quedó
- **Spec aprobado** (`_specs/academia-ia.md`): 25 invariantes. Plan: `docs/plans/2026-11-30-piloto.md`
  (piloto mié 9-dic). B9 (Ley 1581) = deuda 1.b. **D9 (backups) deja de bloquear el piloto**
  (dueño, 2026-12-01: "lo resolvemos cuando empiecen a usarlo") → pasar a deuda en el spec.
- **Rama `claude/feature/academia-ia-v1`, HEAD `6616352`, sin push desde `8ddc628`.**
  - **S1 · Acceso, base y eventos: CERRADO** (checker 6ª corrida, 10/10). I24 cerrado con
    unique `(user_id, provider)` + tests de carrera y de tokens troceados; proxy, guard y DAL leen
    la sesión con `tokenDeSesionActiva`. Mutación viva equivalente: T2 (orden inverso de candidatos).
  - **S2 · Contenido y catálogo:** mergeado, **sin checker todavía**.
  - **S4 · Entregas y revisión: CERRADO** (checker 2.ª corrida, I3 I5 I19 I20). Captura a MinIO
    (bucket privado, URL firmada 60 s, metadatos fuera en JPEG/PNG/WebP sin re-codificar; corpus de
    420 JPEG reales sin falsos rechazos), cola de revisión real, reenvío vinculado. MinIO local en
    :54341/:54342 (imagen fijada por digest); `pnpm db:up` crea el bucket. Variables `S3_*` en `.env.local`.
    Deuda: marcadores JPEG reservados se conservan (sugerido: lista blanca); al quitar EXIF se pierde
    la orientación (fotos verticales de celular se ven de costado).
  - **S3 · Reto y progreso: CERRADO** (checker 2ª corrida, I4 I5 I6 I7 I17 I21). Progreso por
    `(user, reto, paso_id)`, `lib/unlock` (abre con entrega `enviada` o desbloqueo manual con
    evento, sin bypass del superadmin), entregas mínimas texto/link (imagen = 501 hasta S4),
    «Me trabé», Admin · Personas real. Contacto desde `CONTACTO_ACCESO_EMAIL` (nunca en el repo).
- **Verificado tras mergear S4 (HEAD 5c1316f):** lint, typecheck, 254 tests, e2e 5 prod + 56 app.
- **Demo local:** `pnpm db:up && pnpm db:migrate && pnpm db:seed && pnpm dev`; migración 0002
  aplicada en `academia`. En dev aparece el aviso de Next «uncached data during prerendering»
  (desde S1, `getUsuario` fuera de `<Suspense>`); el build de producción pasa.
- **Contenido v2 del dueño** (zip en `docs/content/`, `docs/docs/`, `docs/_specs/`, sin versionar):
  basado en el spec draft viejo → **no se copia**. Trae modelo nuevo (atajos, aplicaciones,
  materiales, `<Ojo>`, caminos, `verificado`, `requiere_codigo`), reto 1 reescrito y
  profundización 02/03/04/06. Guía para próximas entregas: `docs/guia-entrega-contenido.md`.

## Decisión pendiente
1. **Del dueño:** mandar el contenido según `docs/guia-entrega-contenido.md` (faltan tronco 02 y 03,
   «Tu primer agente», profundización 01 y 05, atajos) y confirmar el retiro de «Tu primer bot».
2. Con eso: **S2b · Modelo de contenido v2** (schema, `content:check`, componentes; caminos como
   invariante nuevo I26, no I17) + checker. Incluye el checker pendiente de S2.
3. **S5-mín · Nivelación (toma 1)** (I3, I10, I11, I18): siguiente slice de plataforma para el piloto.
   Después S6-mín (Personas ya está; falta Acceso + lo que pida el piloto) y deploy a Coolify
   (MinIO por digest, usuario de servicio no root, TLS en `S3_PUBLIC_ENDPOINT`).
4. Deudas de S3: `/eventos` sin límite y `recursoUrl` sin validar; Personas muestra los últimos 30
   «Me trabé» (decidir en S6); progreso atado a `id == slug` del archivo.
5. Del dueño: cliente OAuth de Workspace, `CONTACTO_ACCESO_EMAIL` en producción, OK a E1–E7,
   D3 antes de S7, validar la nivelación con 3 personas.

## Por qué frené
- Pedido del dueño ("documenta, seguimos luego") después de dejar la demo andando con la marca nueva.

## Descartado y por qué
- **Desbloquear al aprobar Ger:** convierte al superadmin en cuello de botella de 15 personas.
- **Email y contraseña en v1:** todo el grupo usa Workspace; queda como deuda en spec 1.b.
- **Rankings, puntos y medallas:** desmotivan a perfiles no técnicos y exponen a quien va más lento.
- **Editor web de retos:** Ger escribe MDX; un CMS es otro proyecto.
- **Ejecutar IA dentro de la plataforma:** evita costos y datos sensibles; los retos van en Gemini y n8n.
- **Voseo en la interfaz:** el equipo está en Colombia; español neutro con tú.
- **Los 7 slices completos para el 9-dic:** no entran con cierre por mutation; se recorta por
  "¿perderlo es irreversible?".
- **Recortar gates de seguridad para llegar al 9-dic:** si S4 no cierra el lun 7, el piloto pasa al lun 14.
- **next-auth v5 beta:** el dueño pidió la versión estable; v4.24.15 declara soporte de Next 16.
- **`@auth/drizzle-adapter`:** reemplazado por un adapter propio (control de I1/I24 y sin acoplarse a v5).
- **Perseguir cada variante de cookie para I24:** se eligió una defensa estructural en la base
  (una cuenta por proveedor) que no depende de cómo lleguen las cookies.
- **Contenedor al 100 % del ancho:** en monitores ≥ 1920 px estira tarjetas y texto; se usa 1440 px
  con texto en 70 caracteres.
- **Checker antes de mergear S2:** se postergó por la prioridad del dueño de mostrar la demo.
