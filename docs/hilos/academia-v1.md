# Hilo: academia-v1
actualizado: 2026-12-01

## Dónde quedó
- **Demo en línea: https://academy.lobueno.co** (2026-12-01). Demo mínima en AWS (`infra/aws/minimo/`):
  una EC2 t4g.small en us-east-2 con docker compose (app demo + Postgres + MinIO + Caddy), detrás de
  CloudFront con certificado de ACM en us-east-1 (validado por CNAME en GoDaddy). Contraseña de sitio
  (HTTP Basic) en Secrets Manager; login de prueba con botones «Superadmin (demo)» y 8 participantes
  ficticios; banda «Demo». ~20 USD/mes encendida, ~7,5 apagada (`apagar.sh` / `encender.sh`).
  Superadmin real cargado en la allowlist (parámetro del despliegue, no en el repo).
- **Despliegue completo preparado, sin desplegar** (`infra/aws/academia.yaml`): ECS Fargate + ALB + RDS +
  S3 + Secrets Manager, ~60 USD/mes. Es el destino de producción con Google OAuth.
  Guías: `docs/deploy-aws.md` y `docs/configurar-google-oauth.md` (para TI).
- **Plataforma** (rama `claude/feature/academia-ia-v1`): S1, S3, S4 cerrados por checker; S5-mín, S2b, S5b
  (evaluación inicial v3: empresa, «Otra» con texto, sin Arquitectura, resultado tipo póster) mergeados con
  verificación proporcional (decisión del dueño). Sistema de diseño Lo Bueno aplicado. Admin · Retos para
  revisar contenido. Materiales de texto en ventana. Última verificación: 526 tests, e2e 5 + 69.
- **Contenido:** 17 retos, todos `verificado: pendiente` (en producción no se abre ninguno hasta verificarlos).
  Tronco 02/03, parte del glosario y la plantilla de diseño de agentes son borradores de Claude.

## Decisión pendiente
1. **Verificar el tronco común (retos 1–4)** con la cuenta real (Admin · Retos) y marcar `verificado`.
   Bloquea el piloto: sin eso, en producción nadie puede abrir un reto.
2. **Google OAuth** (TI, `docs/configurar-google-oauth.md`) → desplegar producción en academy.lobueno.co
   con `infra/aws/desplegar.sh --entorno prod` (certificado en us-east-2 para el ALB) y apagar la demo.
3. **D9 backups de producción:** probar una restauración de RDS antes de abrir a todos.
4. **Probar la evaluación** con 3–5 personas (< 7 min; si no, sacar E5).
5. Deudas: atajos sin UI; pregunta de impacto no visible en Admin · Entregas; orientación EXIF;
   `/eventos` sin límite; S6 completo (KPIs) y S7 (feedback) después del piloto; tomas 2 y 3.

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
- **Evaluación v3 (2026-12-01):** se quitó el área «Arquitectura»; «Otra» con texto en E1 y EMPRESA
  (`E1_otra`, `EMPRESA_otra`); pregunta `EMPRESA` segunda sin renumerar E2–E17 (Lo Bueno, Buentipo, 3///Remos,
  Antpack, Percival, Hermano, Otra); reporte por empresa con el mismo umbral de 3; resultado tipo póster
  (`lib/nivelacion/resultado.ts`). `cuestionario_version` 3, `scoring_version` 2. El reporte solo cuenta tomas
  de la versión vigente: las tomas v2 de prueba salen del reporte (nadie real las había respondido).
