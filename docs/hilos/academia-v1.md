# Hilo: academia-v1
actualizado: 2026-12-14

## Dónde quedó
- **PRODUCCIÓN en https://academy.lobueno.co desde 2026-12-14** (commit `b10b00c`, imagen `prod-b10b00c`).
  Es la misma EC2 t4g.small de la demo mínima (`infra/aws/minimo/`, ~20 USD/mes) pasada a
  `--modo produccion`: login **solo con Google Workspace** (cliente OAuth del proyecto `academy-lobueno`,
  secreto en Secrets Manager `SecretoGoogle`), sin login de pruebas, sin datos ficticios (se borraron).
  Allowlist con un solo superadmin (Ger). La demo ya no existe.
- **Respaldos:** copia de Postgres cada hora (`respaldo.sh` + timer systemd) al bucket privado
  `academia-minimo-bucketrespaldos-…` (versionado, 35 días) + snapshot diario del disco (7 días). Primera
  copia verificada en S3. Restaurar: cabecera de `infra/aws/minimo/respaldo.sh`. Guía: `docs/deploy-aws.md`,
  «Producción mínima». Actualizar: `infra/aws/minimo/desplegar.sh --superadmin <correo> --si` (conserva el modo).
- **Contenido:** 43 retos (entregas 08–08e: tronco común 1–7, camino común 1–16, Analizar 1–8, agentes,
  creativa y proyectos), todos con `idea_clave`. Publicados por MDX: 4 del tronco (2, 4, 5, 6). Los otros
  39 pendientes, entre ellos 3 del tronco (`la-ia-predice-no-sabe`, `tu-biblioteca-de-prompts`,
  `que-otro-lo-use-sin-ti`) que bloquean el arranque del tronco.
- **S8 (D18) en producción:** Ger verifica y publica retos desde Admin · Retos (botón «Verificar este reto»,
  `528ab3b`). **S9 (D19) en producción:** «Nivelación» fuera del menú (la encuesta sigue obligatoria al
  primer ingreso, I18), campana de avisos, Admin · Avisos (todos o por área, archivar) y avisos automáticos
  «Reto nuevo»/«Reto actualizado» con línea base archivada. I28–I35 con «pasa» y «rojo al mutar» ✅,
  **sin checker en contexto fresco** (⬜ cerrado).
- Última verificación (2026-12-14): lint y typecheck limpios, 626/626 tests, e2e 5 + 86 con axe.

## Decisión pendiente
1. **Verificar en Admin · Retos los 3 retos del tronco común que faltan** (ver arriba): sin eso nadie
   puede empezar. Después, invitar a los primeros usuarios en Admin → Acceso.
2. **Legal:** revisar el reto «Confidencialidad y secreto profesional con IA» antes de publicarlo.
3. **¿Correr el checker sobre S8 y S9?** Hoy solo tienen mutaciones del maker y una propia; prioridad
   del dueño fue tenerlo andando.
4. **D9:** ensayar una restauración desde la copia horaria (pg_restore en una base aparte).
5. Deudas: Ley 1581 (B9, antes de abrir fuera del piloto); export CSV de la nivelación (cuando lo pida);
   la campana no aparece dentro de /admin; avisos automáticos sin evento propio; atajos sin pantalla;
   tomas 2 y 3 de la evaluación; S6 (KPIs) y S7 (feedback).

## Por qué frené
- Fin de la sesión (`/cierre`) con producción andando, login de Google probado por Ger y S9 desplegado y
  pusheado. Lo siguiente depende de Ger (verificar retos e invitar gente), no de código.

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
- **Evaluación v3 (2026-12-01):** se quitó el área «Arquitectura»; «Otra» con texto en E1 y EMPRESA
  (`E1_otra`, `EMPRESA_otra`); pregunta `EMPRESA` segunda sin renumerar E2–E17 (Lo Bueno, Buentipo, 3///Remos,
  Antpack, Percival, Hermano, Otra); reporte por empresa con el mismo umbral de 3; resultado tipo póster
  (`lib/nivelacion/resultado.ts`). `cuestionario_version` 3, `scoring_version` 2. El reporte solo cuenta tomas
  de la versión vigente: las tomas v2 de prueba salen del reporte (nadie real las había respondido).
- **Stack completo `academia-prod` (ECS + ALB + RDS, ~60 USD/mes) para los primeros usuarios (2026-12-14):**
  el dueño pidió reducir costos al máximo. Se borró sin uso (stack, bucket vacío y snapshot vacío). La
  plantilla `infra/aws/academia.yaml` queda en el repo para cuando haga falta alta disponibilidad.
- **Certificado SSL de GoDaddy:** se usa el gratuito de ACM (el de us-east-1 del CloudFront). El de us-east-2
  pedido para el ALB quedó sin uso (gratis; se puede borrar).
- **Publicar retos solo por MDX + despliegue:** reemplazado por D18 (verificar desde Admin · Retos, al instante).
- **Correo en las notificaciones (D19):** solo campana; evita SES y una dependencia nueva.
- **Editar avisos:** fuera de v1; se archiva y se escribe otro.
- **Botón de exportar la nivelación a CSV:** el dueño dijo que todavía no hace falta (2026-12-14).
