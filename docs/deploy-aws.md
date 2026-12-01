# Despliegue en AWS (D16)

Academy LoBueno corre en AWS así: **ECS Fargate** detrás de un **ALB** con HTTPS, **RDS PostgreSQL** (cifrado, snapshots
automáticos de 7 días), un **bucket S3 privado** (bloqueo de acceso público, versionado y cifrado) para las capturas,
**Secrets Manager** para los secretos, **CloudWatch** para los logs y **ECR** para la imagen. Región por defecto:
**us-east-2 (Ohio)**, parametrizable con `--region` o `AWS_REGION`. Primero **staging**, después **prod** (mismo template,
dos stacks: `academia-staging` y `academia-prod`) y, si hace falta, **demo** (`academia-demo`).

Todo vive en `infra/aws/` (`academia.yaml`, `desplegar.sh`, `destruir.sh`) y en el `Dockerfile` de la raíz.
**Nada de esto crea recursos hasta que tú corras `desplegar.sh` y confirmes**; todo recurso en AWS cuesta dinero.

## Decisiones de diseño

- **Red: VPC por defecto, sin NAT.** Es lo más barato (un NAT cuesta ~32 USD/mes). Las tareas Fargate llevan IP pública solo
  para alcanzar ECR, S3 y Secrets Manager, pero su grupo de seguridad **solo acepta al ALB**. RDS vive en las mismas
  subredes con `PubliclyAccessible: false` y su grupo de seguridad **solo acepta a la tarea**: no se llega desde internet.
  Grupos de seguridad: ALB 443 abierto (y 80 que redirige); tarea solo desde el ALB; RDS solo desde la tarea.
- **Permisos:** el rol de la tarea puede hacer `GetObject`, `PutObject` y `DeleteObject` **solo** sobre el bucket; la app
  no usa claves de S3 (el SDK toma el rol). El rol de ejecución solo lee los secretos de este stack.
- **Base de datos:** la contraseña la gestiona RDS en Secrets Manager (`ManageMasterUserPassword`); la tarea recibe
  `DB_HOST/DB_USER/DB_PASSWORD/DB_NAME` y la app arma la URL. La conexión va **siempre cifrada** (`ssl: "require"` en
  producción). `require` cifra pero no verifica el certificado; endurecer a verificación completa con el bundle de RDS
  queda como mejora.
- **Migraciones** sin `drizzle-kit`: `node scripts/migrar.ts` dentro de la imagen, como **tarea única** antes de actualizar
  el servicio. Si falla, `desplegar.sh` se detiene y no actualiza nada.
- **Arranque seguro:** en producción la app **se niega a arrancar** (sale con un mensaje claro) si falta una variable
  obligatoria o si están `AUTH_TEST_PROVIDER`, `CONTENIDO_PENDIENTE_ABIERTO` o `CONTENT_DIR` (salvo la demo).
- **Imagen sin login de pruebas:** el build de producción no compila `route.prueba.ts` y el `Dockerfile` **falla** si
  `test-login` aparece en una imagen que no sea demo. La imagen demo solo se construye con
  `--build-arg AUTH_TEST_PROVIDER=1` y se etiqueta `demo-<sha>`.

## Requisitos (los tienes que hacer tú antes del primer despliegue)

1. **Perfil de AWS CLI v2.** Configúralo en tu máquina; **no pegues claves en chats ni las guardes en el repo**:
   ```bash
   aws configure --profile default      # o: aws configure sso && aws sso login
   export AWS_PROFILE=default           # es el valor por defecto de los scripts
   aws sts get-caller-identity          # debe mostrar tu cuenta
   ```
   El usuario o rol necesita permisos de CloudFormation, ECS, ECR, EC2/ELB, RDS, S3, IAM (crear roles), Secrets Manager,
   CloudWatch Logs y CloudFront. Para la primera vez lo más simple es un administrador de la cuenta.
2. **Docker** corriendo (el build usa `--platform linux/arm64`; Fargate ARM es ~20 % más barato) y `git`.
3. **Dominio con DNS** (solo staging y prod; la demo no lo necesita): decide los nombres, por ejemplo
   `staging.academia.tuempresa.com` y `academia.tuempresa.com`, y quién edita el DNS.
4. **Certificado de ACM** (solo staging y prod), **en la misma región del despliegue (us-east-2)**:
   - ACM > Solicitar certificado público > tu dominio (uno por dominio, o uno con comodín).
   - Valida por DNS: ACM te da un registro CNAME; créalo en tu DNS y espera a que el estado sea **Emitido**.
   - Copia su ARN (`arn:aws:acm:us-east-2:...`). `desplegar.sh` comprueba que exista y esté emitido.
   - **Si algún día pones CloudFront con dominio propio** (esta plantilla no lo hace: CloudFront solo se usa en la demo, con
     su dominio `*.cloudfront.net`), ese certificado **sí tiene que estar en us-east-1** (regla de CloudFront).
     **La demo no necesita ningún certificado de ACM.**
5. **Cliente OAuth de Google Workspace** (solo staging y prod; no hace falta para la demo):
   - Google Cloud Console > APIs y servicios > Credenciales > Crear credenciales > ID de cliente de OAuth > Aplicación web.
   - Tipo de usuario **Interno** (solo tu Workspace).
   - **URI de redireccionamiento autorizado:** `https://<dominio>/api/auth/callback/google`
     (uno por entorno: staging y prod).
   - Guarda el **ID de cliente** y el **secreto**.
6. **Completar el secreto de Google** (después del primer despliegue, porque el secreto lo crea el stack):
   ```bash
   aws secretsmanager put-secret-value \
     --secret-id "$(aws cloudformation describe-stacks --stack-name academia-staging \
        --query "Stacks[0].Outputs[?OutputKey=='SecretoGoogleArn'].OutputValue" --output text)" \
     --secret-string '{"client_id":"TU_ID.apps.googleusercontent.com","client_secret":"TU_SECRETO"}'
   ```
   Hasta que lo completes, la app **no arranca en staging/prod** (falta `AUTH_GOOGLE_ID`); es a propósito. Después de
   guardarlo, reinicia: `aws ecs update-service --cluster academia-staging --service app --force-new-deployment`.
7. **Correo del superadmin y de contacto** (`--superadmin`, `--contacto`).

## Desplegar staging

```bash
# 1) Mira qué haría, sin tocar nada (change set de CloudFormation que se borra al final)
infra/aws/desplegar.sh --entorno staging --dominio staging.academia.tuempresa.com \
  --certificado arn:aws:acm:us-east-2:111111111111:certificate/xxxx --superadmin ger@tuempresa.com --plan

# 2) Despliega (pide confirmación; --si la omite)
infra/aws/desplegar.sh --entorno staging --dominio staging.academia.tuempresa.com \
  --certificado arn:aws:acm:us-east-2:111111111111:certificate/xxxx --superadmin ger@tuempresa.com
```

El script, en orden: verifica prerrequisitos (perfil, región, Docker, certificado emitido) -> crea el repo de ECR si falta
-> construye y sube la imagen con tag = SHA corto de git -> despliega o actualiza el stack (la primera vez tarda 15 a
25 minutos por RDS) -> corre las migraciones como tarea única y espera (falla si falla) -> actualiza el servicio y espera
a que quede estable. Al final imprime la URL y qué falta: **crear el CNAME** de tu dominio hacia el nombre del ALB y
**completar el secreto de Google** (requisito 6).

Es idempotente: volver a correrlo con el mismo commit no reconstruye la imagen y solo aplica diferencias.
Mientras no exista el DNS, prueba con `curl -k https://<dns-del-alb>/api/salud` (da `{"ok":true}`).

Variables útiles: `AWS_PROFILE` (por defecto `default`), `AWS_REGION` (por defecto `us-east-2`), `--vpc` y `--subredes`
si no quieres usar la VPC por defecto.

## Desplegar producción

Igual que staging, con `--entorno prod` y el dominio y el certificado de producción. Reglas:

1. **Prueba primero en staging**, incluida la restauración de un backup (siguiente sección). El spec (D9) pide ensayar una
   restauración antes de abrir a todos.
2. Producción activa `DeletionProtection` en RDS y retiene los logs 90 días.
3. Cada despliegue de código = commit + `desplegar.sh`. Para volver atrás, despliega un commit anterior (su imagen sigue
   en ECR, se conservan las últimas 20); el servicio también revierte solo si el nuevo no queda sano (circuit breaker).

## Restaurar un backup de RDS

RDS toma snapshots automáticos diarios y los conserva **7 días** (permite restaurar a cualquier minuto de esa ventana).
Al borrar el stack con `destruir.sh` queda además un snapshot final.

```bash
# Ver el id de la instancia y los snapshots
aws rds describe-db-instances --query 'DBInstances[?DBName==`academia`].[DBInstanceIdentifier,DBSubnetGroup.DBSubnetGroupName,VpcSecurityGroups[0].VpcSecurityGroupId]' --output text
aws rds describe-db-snapshots --db-instance-identifier <instancia> --query 'DBSnapshots[].[DBSnapshotIdentifier,SnapshotCreateTime]' --output text

# A) A un instante exacto (nueva instancia; la original no se toca)
aws rds restore-db-instance-to-point-in-time --source-db-instance-identifier <instancia> \
  --target-db-instance-identifier academia-restaurada --restore-time 2026-12-20T14:30:00Z \
  --db-subnet-group-name <grupo-de-subredes> --vpc-security-group-ids <sg-de-la-db> --no-publicly-accessible

# B) Desde un snapshot
aws rds restore-db-instance-from-db-snapshot --db-snapshot-identifier <snapshot> \
  --db-instance-identifier academia-restaurada --db-subnet-group-name <grupo-de-subredes> \
  --vpc-security-group-ids <sg-de-la-db> --no-publicly-accessible
```

Valida que la restaurada tiene los datos (la base no es pública: se consulta desde una tarea en la VPC). Lanza la tarea de
migración con el comando cambiado y `DB_HOST` apuntando a la nueva instancia:

```bash
aws ecs run-task --cluster academia-staging --launch-type FARGATE --task-definition <DefMigracion del stack> \
  --network-configuration "awsvpcConfiguration={subnets=[<subred>],securityGroups=[<SgTarea>],assignPublicIp=ENABLED}" \
  --overrides '{"containerOverrides":[{"name":"migracion","environment":[{"name":"DB_HOST","value":"<endpoint-restaurada>"}],
    "command":["node","-e","const p=require(\"postgres\")(process.env.DB_URL||`postgres://${encodeURIComponent(process.env.DB_USER)}:${encodeURIComponent(process.env.DB_PASSWORD)}@${process.env.DB_HOST}/academia`,{ssl:\"require\"});p`select count(*) from users`.then(r=>{console.log(r);process.exit(0)})"]}]}'
aws logs tail /academia/staging --since 10m
```

(Las credenciales de la instancia restaurada son las mismas que las de la original: viene de su snapshot.) **El corte real**
(que la app use la instancia restaurada) no está automatizado: el template apunta a la instancia que él creó. Si ocurre de
verdad, lo más seguro es restaurar y luego ajustar el stack; pídelo como una tarea aparte para no improvisar en un incidente.
El bucket de capturas tiene **versionado**: un objeto borrado o pisado se recupera de sus versiones anteriores (90 días).

## Demo para stakeholders

Sirve para mostrar la plataforma **antes de tener el cliente de Google**. Es un stack aparte (`academia-demo`), con una
imagen aparte (`demo-<sha>`, la única con login de pruebas), **datos ficticios** y **toda la plataforma detrás de una
contraseña**. Usa el dominio de CloudFront (`https://xxxx.cloudfront.net`), así que **no necesita dominio ni certificado de
ACM**.

**Cómo desplegarla**

```bash
infra/aws/desplegar.sh --entorno demo --superadmin ger@tuempresa.com --plan   # opcional: ver qué haría
infra/aws/desplegar.sh --entorno demo --superadmin ger@tuempresa.com
```

Construye la imagen demo (`--build-arg AUTH_TEST_PROVIDER=1`), crea el stack, genera la contraseña en Secrets Manager
(`DEMO_PASSWORD`, mínimo 16 caracteres), migra, carga los datos ficticios (`scripts/seed-demo.ts`: un superadmin
`ger-demo@academia.test`, 8 participantes `@academia.test` de varias áreas y empresas, evaluaciones, progreso, entregas
aprobada, con ajuste y pendientes, y dos «Me trabé») y actualiza el servicio. **Muestra la contraseña una sola vez, al
final de la primera creación**: guárdala. Para verla después:
`aws secretsmanager get-secret-value --secret-id <SecretoDemoArn del stack> --query SecretString --output text`.

**Cómo compartir la contraseña**

- Pasa la URL por un canal y la contraseña **por otro** (por ejemplo, URL por correo y contraseña por mensaje directo).
- Todo el sitio, incluso `/ingresar`, pide la contraseña con un diálogo del navegador (HTTP Basic: el usuario puede ser
  cualquiera, la clave es `DEMO_PASSWORD`). Solo `/api/salud` queda abierto.
- Para cambiarla: `aws secretsmanager put-secret-value` con un valor de 16+ caracteres y reinicia el servicio
  (`--force-new-deployment`).

**Qué se ve**

- Una banda fija en todas las pantallas: «Demo · los datos son ficticios y se pueden borrar».
- En `/ingresar`, botones para entrar como **Superadmin (demo)** o como cada participante ficticio (solo los que están en
  la allowlist), en vez de pedir un correo. Sin botón de Google mientras no haya cliente OAuth.
- Los 17 retos abiertos (incluidos los `verificado: pendiente`), y el panel de admin con Personas, Entregas y Evaluación con
  vida (el reporte respeta el umbral de 3 personas: marketing y dos empresas lo pasan).

**Cómo apagarla cuando llegue el OAuth**

```bash
infra/aws/destruir.sh --entorno demo        # borra app, ALB, CloudFront, RDS y secretos; conserva bucket y snapshot final
```

Después despliega staging y prod normalmente (sin login de pruebas: sus imágenes no lo compilan). Los datos ficticios no
pasan a staging ni a prod. Si quieres rehacer la demo sin borrar el stack: `seed-demo` es idempotente (correrlo dos veces
deja lo mismo).

## Apagar un entorno

`infra/aws/destruir.sh --entorno staging|prod|demo` pide escribir el nombre del stack. **Conserva el bucket de capturas**
(`DeletionPolicy: Retain`) y deja un **snapshot final de RDS**; no borra el repositorio de ECR. Producción tiene
`DeletionProtection`: hay que apagarla a mano antes (decisión consciente).

## Costos aproximados por mes (us-east-2, un entorno, sin descuentos)

Estimados con precios públicos a la fecha de esta guía; confírmalos con la calculadora de AWS antes de contratar.

| Concepto | USD/mes |
|---|---|
| Fargate ARM, 1 tarea de 0,5 vCPU y 1 GB, 24/7 | ~15 |
| ALB (hora + capacidad) | ~18 |
| IPv4 públicas (2 del ALB + 1 de la tarea, 0,005 USD/h cada una) | ~11 |
| RDS `db.t4g.micro` + 20 GB gp3 + backups dentro de la cuota | ~14 |
| Secrets Manager (5 secretos) | ~2 |
| CloudWatch Logs, S3, ECR | ~2 |
| CloudFront (solo demo; dentro del nivel gratuito) | ~0 |
| **Total por entorno** | **~60** |

Staging + producción: ~120. La demo es otro entorno completo mientras exista (~60): **apágala cuando termine**.
Para ahorrar en staging, `destruir.sh` entre sesiones (deja el snapshot; los datos de staging suelen ser desechables).

### Alternativa más barata: Lightsail

Para un piloto de pocas personas, **Lightsail containers + base Lightsail PostgreSQL + S3** cuesta ~25 a 30 USD por entorno:
servicio de contenedores `micro` (~10), base `micro` (~15, con snapshots) y el bucket de capturas en S3. Trade-offs:
no hay VPC por defecto con grupos de seguridad finos (la base se conecta por red privada de Lightsail), el rol de IAM
de la tarea no existe (habría que usar claves de IAM de solo Get/Put/Delete sobre el bucket, en secretos), y el
balanceador/HTTPS lo trae el propio servicio. La imagen Docker es la misma. No está automatizado en este repositorio:
si se elige, hay que escribir su propio script. Mientras tanto la decisión D16 es ECS Fargate.

## Variables de entorno de la imagen

| Variable | Obligatoria en producción | Notas |
|---|---|---|
| `DATABASE_URL` **o** `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | sí | En AWS se usan las `DB_*` (secreto de RDS). |
| `NEXTAUTH_URL` | sí | `https://...` (solo `localhost` puede ser http). |
| `NEXTAUTH_SECRET` (o `AUTH_SECRET`) | sí | Mínimo 32 caracteres. Lo genera Secrets Manager. |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | sí (no en la demo) | Del secreto de Google. |
| `SUPERADMIN_EMAIL`, `CONTACTO_ACCESO_EMAIL` | sí | |
| `S3_BUCKET`, `S3_REGION` | sí | Sin `S3_ACCESS_KEY`/`S3_SECRET_KEY`: usa el rol de la tarea. `S3_ENDPOINT` y `S3_FORCE_PATH_STYLE` son solo para MinIO local. |
| `AUTH_TEST_PROVIDER`, `CONTENIDO_PENDIENTE_ABIERTO` | **prohibidas** (salvo demo) | La app sale con error. |
| `CONTENT_DIR`, `CONTENT_PUBLIC_DIR` | **prohibidas** | Solo para tests. |
| `MODO_DEMO=1`, `DEMO_PASSWORD` (16+) | solo demo | Con `AUTH_TEST_PROVIDER=1` en producción la app solo arranca con las dos. |

## Probar la imagen en local (sin AWS)

```bash
docker build -t academia:prod .
docker build --build-arg AUTH_TEST_PROVIDER=1 -t academia:demo .
# Base propia (no la de desarrollo) en el Postgres de `pnpm db:up`:
docker exec academia-postgres psql -U academia -d postgres -c "create database academia_docker"
docker run --rm -e "DATABASE_URL=postgres://academia:academia_local@host.docker.internal:54340/academia_docker?sslmode=disable" \
  academia:prod node scripts/migrar.ts
docker run -d --name academia-prueba -p 3201:3000 --env-file mi-entorno-falso.env academia:prod
curl -s localhost:3201/api/salud        # {"ok":true}
```

`sslmode=disable` solo se acepta hacia `localhost` o `host.docker.internal`; en AWS la conexión siempre va cifrada.
