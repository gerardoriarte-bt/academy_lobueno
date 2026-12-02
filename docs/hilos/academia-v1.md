# Hilo: academia-v1
actualizado: 2026-12-02

## Dónde quedó
- **Demo en línea: https://academy.lobueno.co** (actualizada 2026-12-02, commit `4b4232c`). Demo mínima en
  AWS (`infra/aws/minimo/`): una EC2 t4g.small en us-east-2 (app demo + Postgres + MinIO + Caddy) detrás de
  CloudFront con certificado de ACM en us-east-1 (CNAMEs en GoDaddy). **Demo pública** (`--publica`, sin
  contraseña): Acceso de solo lectura, sin subida de archivos, `noindex`. Login con botones «Superadmin
  (demo)» y 8 participantes ficticios. ~20 USD/mes encendida, ~7,5 apagada (`apagar.sh` / `encender.sh`).
  Actualizar: `infra/aws/minimo/desplegar.sh --superadmin <correo> --si` (conserva dominio y modo público).
- **Producción preparada, sin desplegar** (`infra/aws/academia.yaml`): ECS Fargate + ALB + RDS + S3,
  ~60 USD/mes. Guías: `docs/deploy-aws.md` y `docs/configurar-google-oauth.md` (para TI).
- **Plataforma** (rama `claude/feature/academia-ia-v1`): acceso y roles, retos con caminos y rutas,
  progreso, entregas con captura y revisión, «Me trabé», evaluación inicial v3 con reporte, Personas,
  Admin · Retos (con «Qué verificar» por reto), Admin · Plan (matriz ruta × nivel, huecos, cobertura por área,
  checklist), inicio con mapa animado «Tres pasos, a tu ritmo», enlace a Admin para el superadmin, sistema de
  diseño Lo Bueno. Última verificación: 578 tests, e2e 5 + 80.
- **Contenido:** 17 retos. **Tronco común 1–4 verificado por Ger (2026-12-02)**: publicado. Los 13 retos de
  rutas siguen pendientes. Migración Gems → skills de Workspace / NotebookLM aplicada (entrega 02c).
  Organización por nivel y área: `docs/mapa-de-retos.md`; ideas y huecos: `content/plan.yml`.
  Videos de los retos 1 y 3 sin grabar (quedan como «MEDIA pendiente» en el MDX).

## Decisión pendiente
1. **Google OAuth** (TI, `docs/configurar-google-oauth.md`) → desplegar producción en academy.lobueno.co
   (`infra/aws/desplegar.sh --entorno prod`, certificado en us-east-2 para el ALB), cambiar el CNAME y
   apagar la demo. Antes: confirmar con TI que las skills de Workspace estén habilitadas (y en español).
2. **D9 backups:** probar una restauración de RDS en producción antes de abrir a todos.
3. **Lista de invitados del piloto** para Admin → Acceso.
4. **Probar la evaluación inicial** con 3–5 personas (< 7 min; si no, sacar E5).
5. **Contenido:** verificar las rutas (empezar por Arquitectura de agentes 1 y Proyectos con IA 1, que son
   nivel 2); escribir la ruta `documentos` (legal sin ruta propia), la entrada n2 de `creativa`, la ruta
   `datos` y los atajos (prioridades en Admin · Plan). Grabar los videos del tronco.
6. Deudas: atajos sin pantalla; pregunta de impacto no visible en Admin · Entregas; orientación EXIF;
   `/eventos` sin límite; S6 completo (KPIs) y S7 (feedback) después del piloto; tomas 2 y 3 de la evaluación.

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
