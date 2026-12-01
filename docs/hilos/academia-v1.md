# Hilo: academia-v1
actualizado: 2026-11-30

## Dónde quedó
- **Spec aprobado** (`_specs/academia-ia.md`): 25 invariantes. B1–B7 del challenger → I17–I23;
  I24 (enlace de cuentas) e I25 (cookies) salieron del checker de S1. B8 = gate del piloto;
  B9 (Ley 1581) = deuda 1.b por decisión del dueño. Plan: `docs/plans/2026-11-30-piloto.md`
  (piloto mié 9-dic).
- **Hecho y en el repo** (rama `claude/feature/academia-ia-v1`, último commit `8dc01b9`;
  4 commits locales sin push al cierre):
  - V0 visual + marca **Academy LoBueno** (logo `public/LobuenoLogo.png`, `lib/marca.ts`),
    contenedor 1440 px.
  - **S1 · Acceso, base y eventos**: next-auth 4.24.15 (estable) con adapter propio, sesiones en
    BD, allowlist única para todo proveedor, guard de `/admin` en todas las capas, Admin · Acceso
    real, superadmin nunca en cero, `lib/events`, login de prueba con doble barrera.
    Checker: **9 de 10 cerrados; I24 NO CERRADO** — sin caminos de explotación, pero faltan 2
    tests (carrera de `linkAccount` con `onConflictDoNothing` sin target; token troceado en
    varios `.N` desordenados en «lectura SOLA»). Proxy y guard aún leen la primera cookie.
    **Maker 2026-12-01 (listo para el checker):** test de `linkAccount` en paralelo (15 rondas x 6,
    exactamente 1 fulfilled), token troceado `.2/.0/.1` en camino (b) y «lectura SOLA», unit de
    `tokensCandidatos`; proxy, `exigirSuperadminEnApi` y el DAL ahora usan `tokenDeSesionActiva`
    (`lib/auth/sesion.ts`, sobre `tokensCandidatos`) y se quitó `tokenDesdeCookieHeader`. No probado
    con mutación: el DAL (`tokenActual`), solo cubierto por e2e.
  - **S2 · Contenido y catálogo** (en worktree, mergeado): MDX + Zod (I8), links (I9),
    `pnpm content:check` (lychee en Docker), retos 1 y 2 reales como **borrador**, 3 y 4
    «Próximamente», glosario, muestra ficticia «Café Aurora». **Sin checker todavía.**
- **Verificado tras el último cambio:** lint, typecheck, 114 tests, content:check, e2e 5 prod + 47 app.
- **Demo local:** `pnpm db:up && pnpm db:migrate && pnpm db:seed && pnpm dev`, ingreso de prueba
  con el `SUPERADMIN_EMAIL` de `.env.local`. Progreso, entregas y Personas siguen mock.

## Decisión pendiente
1. **Al retomar:** push de los 4 commits; después maker → 2 tests de I24 + alinear proxy/guard a
   `tokensCandidatos` → checker solo de I24 → cerrar S1.
2. Checker de S2 (deuda por la prioridad "demo primero").
3. **S3 · Reto y progreso** (progreso real, desbloqueo, "Me trabé" en BD): el siguiente slice.
4. Del dueño: revisar los textos de los retos 1 y 2 (botones de Gemini/n8n sin verificar; reto 1
   con 14 pasos para 30 min) y probarlos con una persona no técnica.
5. Del dueño: D9 destino de backups (gate del piloto), cliente OAuth de Workspace (al final),
   OK a las deudas E1–E7, D3 antes de S7, validar la nivelación con 3 personas.
6. Documentar `estado: borrador` en el spec y en `docs/retos-contenido.md` (lo agregó S2 por E4).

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
