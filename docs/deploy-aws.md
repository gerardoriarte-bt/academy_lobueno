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

## Demo mínima (una EC2)

> **Estado (2026-12-01):** desplegada en `https://academy.lobueno.co` (stack `academia-minimo`, us-east-2).
> Dominio propio en la demo: certificado de ACM **en us-east-1** (lo exige CloudFront), validado con un CNAME
> en GoDaddy, y `academy` → CNAME al dominio de CloudFront (output `DominioCloudFront`). Se despliega con
> `--dominio academy.lobueno.co --certificado-cf <ARN us-east-1>`; en actualizaciones posteriores el script
> conserva el dominio y alinea la URL pública de la instancia.


Alternativa **barata** a la demo de arriba, hecha solo para que los stakeholders **revisen** la plataforma. Es un stack aparte
(`academia-minimo`) que **no toca** el despliegue completo: vive en `infra/aws/minimo/` y usa la misma imagen demo
(`demo-<sha>`, con login de pruebas, contraseña y datos ficticios). **Nada crea recursos hasta que corras `desplegar.sh` y
confirmes.**

**Qué crea**

- **Una sola EC2 `t4g.small`** (ARM, 2 GB, Amazon Linux 2023) con **EBS gp3 de 20 GB cifrado** y **Elastic IP**.
- En esa máquina, **docker compose** (`infra/aws/minimo/compose.yaml`): la app (imagen demo desde ECR), **Postgres 17** y
  **MinIO** (misma imagen, fijada por digest, que el `docker-compose.yml` local) con volúmenes en el EBS, y un proxy
  **Caddy** (imagen fijada por digest). Postgres y MinIO viven solo en la red interna de compose: **no publican puertos**.
- **HTTPS sin dominio:** CloudFront con su dominio `*.cloudfront.net` delante de la EC2. El grupo de seguridad acepta el
  **puerto 80 solo desde la prefix list de CloudFront** y, además, **Caddy devuelve 403 a todo lo que no traiga el header
  secreto** `X-Origen-Verificado` que CloudFront agrega (el secreto lo genera el stack).
- **Sin SSH:** no hay puerto 22 ni llave. Se entra por **SSM Session Manager**. El rol de la instancia solo tiene SSM, lectura
  del repo de ECR y de sus 4 secretos.
- **4 secretos** generados en Secrets Manager: contraseña de la demo, `NEXTAUTH_SECRET`, secreto del header de origen y
  contraseña de Postgres. (La clave interna de MinIO se genera en la instancia y no sale de ahí.)
- **Respaldo:** snapshot diario del EBS con Data Lifecycle Manager, retención 7. Son datos ficticios, pero existe.
- **Capturas** en MinIO dentro de la instancia (no hace falta S3). El navegador las lee por URL firmada de 60 s a través del
  mismo dominio de CloudFront (Caddy enruta `/academia-capturas/*` a MinIO); el bucket sigue privado.

**Por qué es más barata:** una máquina en lugar de Fargate + ALB (el ALB solo cuesta ~18 USD) + RDS + 3 IPv4 públicas, y se puede
**apagar entre revisiones** pagando solo disco e IP.

**Cómo desplegar** (hace falta un perfil de AWS CLI y Docker, igual que el despliegue completo; el correo es **tuyo y no se
guarda en el repo**: pásalo siempre con `--superadmin`)

```bash
infra/aws/minimo/desplegar.sh --superadmin tu-correo@ejemplo.com --plan   # opcional: change set temporal, se borra al final
infra/aws/minimo/desplegar.sh --superadmin tu-correo@ejemplo.com          # pide confirmación; --si la omite
```

Crea el repo de ECR si falta, construye y sube la imagen demo (`linux/arm64`), crea el stack (10 a 15 minutos: CloudFront y el
arranque de la instancia; si el arranque falla, el stack hace rollback) y **muestra la contraseña una sola vez**. Para verla
después, el stack da el comando (`ComandoClave` en las salidas de CloudFormation):
`aws secretsmanager get-secret-value --secret-id <SecretoDemoArn> --query SecretString --output text`.
Opciones: `--tipo t4g.small|t4g.medium|t4g.large`, `--region` (por defecto `us-east-2`), `--vpc` y `--subred`.

**Qué se ve y cómo se entra:** igual que la demo completa (diálogo del navegador pidiendo la contraseña, usuario cualquiera; banda
«Demo · los datos son ficticios…»; botones para entrar como **Superadmin (demo)** o como cada persona ficticia). Tu correo real
queda en la **allowlist como superadmin** (`SUPERADMIN_EMAIL` + el seed normal, además de `ger-demo@academia.test`), pero la
pantalla de ingreso **no lo muestra** (solo lista las personas de la demo), y la pantalla «Pide acceso» lleva un contacto
ficticio. Mientras no haya Google OAuth, para entrar se usa «Superadmin (demo)».

**Apagar y encender** (la Elastic IP no cambia, así que la URL de CloudFront sigue igual; los contenedores arrancan solos)

```bash
infra/aws/minimo/apagar.sh      # stop de la instancia: dejas de pagar la EC2
infra/aws/minimo/encender.sh    # start y espera a que /api/salud responda (1 a 3 minutos)
```

**Actualizar** (nuevo commit): vuelve a correr `desplegar.sh --superadmin …`. En una actualización construye la imagen nueva
(`demo-<sha>`), cambia el parámetro de SSM con el tag y manda por `aws ssm send-command` a la instancia
`/opt/academia/actualizar.sh`: baja la imagen, **migra**, corre el seed demo y el seed normal, y reinicia. La instancia debe
estar encendida. Los valores que reemplazarían la máquina (VPC, subred, AMI) se **conservan** del stack. Cambiar el correo del
superadmin en una actualización **no** se aplica a la máquina existente (solo vale al crear): para cambiarlo, destruye y crea, o
edita `/opt/academia/.env` por Session Manager y corre `/opt/academia/actualizar.sh`.

**Entrar a la máquina** (sin SSH): `aws ssm start-session --target <InstanciaId>` (hace falta el plugin de Session Manager).
Log del arranque: `/var/log/academia-arranque.log`; contenedores: `cd /opt/academia && sudo docker compose ps`.

**Destruir**

```bash
infra/aws/minimo/destruir.sh    # pide escribir el nombre del stack; antes toma un snapshot final del disco y lo conserva
```

Se borran la instancia, la Elastic IP, CloudFront y los secretos. **Se conservan** el snapshot final, los snapshots diarios que ya
hubiera y el repo de ECR (cuestan centavos hasta que los borres; el script imprime los comandos).

**Costo aproximado por mes** (us-east-2, precios públicos de lista, 730 h/mes; confírmalos con la calculadora de AWS)

| Recurso | Encendida | Apagada |
|---|---|---|
| EC2 `t4g.small` (0,0168 USD/h) | ~12,3 | 0 |
| EBS gp3 20 GB (0,08 USD/GB-mes) | ~1,6 | ~1,6 |
| IPv4 pública (la Elastic IP, 0,005 USD/h; se cobra también apagada) | ~3,7 | ~3,7 |
| CloudFront (nivel gratuito permanente: 1 TB y 10 M de solicitudes) | 0 | 0 |
| Snapshots diarios (incrementales, 0,05 USD/GB-mes; ~6 a 10 GB reales) | ~0,5 | ~0,3 |
| Secrets Manager (4 secretos × 0,40 USD) | ~1,6 | ~1,6 |
| ECR (imagen demo ~110 MB comprimida, se conservan las últimas 10) | ~0,2 | ~0,2 |
| SSM Session Manager, parámetro SSM estándar, Data Lifecycle Manager | 0 | 0 |
| **Total** | **~20** | **~7,5** |

(Si la instancia pasa a `t4g.medium`, suma ~12 USD/mes encendida.) Para llegar a ~5 apagada hay que **destruir** y volver a crear
cuando haga falta (queda solo el snapshot final y el repo de ECR).

**Límites (a propósito)**

- **Una sola máquina, sin alta disponibilidad:** si se cae o se reinicia, la demo queda caída unos minutos; un fallo del disco o
  de la zona se arregla restaurando el último snapshot (pérdida de hasta 24 h de datos ficticios).
- Postgres, MinIO y la app comparten 2 GB de RAM y un disco: está dimensionado para **unas pocas personas revisando**, no
  para uso real ni para medir carga.
- **Solo para revisión:** datos ficticios, login de pruebas y contraseña única. **No** es staging ni producción, y sus datos no
  pasan a ellos.
- Sin dominio propio ni Google OAuth (la URL es `*.cloudfront.net`). El certificado de Postgres es autofirmado (red interna).
- Los secretos que la app necesita quedan en `/opt/academia/.env` de la máquina (solo root) y la clave de MinIO nace ahí.
- El AMI se fija al crear; para otro AMI hay que destruir y crear (cambiarlo reemplazaría la instancia).
- `compose.yaml` es la fuente: el que corre en la instancia va **incrustado** en `academia-minimo.yaml`. Si lo editas, corre
  `infra/aws/minimo/sincronizar-compose.sh` (y `--verificar` lo comprueba; `desplegar.sh` lo corre antes de tocar nada).

## Producción mínima (una EC2, la que se usa desde 2026-12-14)

Decisión del dueño (2026-12-14): para los primeros usuarios, producción corre en la **misma máquina barata de la demo
mínima** (~20 USD/mes) en vez del stack completo (~60 USD/mes). El stack `academia-prod` se borró sin haberse usado.
Se resigna la alta disponibilidad (si la máquina falla, se restaura desde el respaldo); se mantiene el registro completo
de usuarios, progreso, entregas y eventos en Postgres.

**Qué cambia frente a la demo** (`infra/aws/minimo/desplegar.sh --modo produccion`):

- Imagen `prod-<sha>` **sin login de pruebas** (el `Dockerfile` falla si aparece). Se entra con **Google Workspace**.
- Sin datos ficticios: `actualizar.sh` solo corre `seed.ts` (el superadmin de `--superadmin`). Los retos vienen del repo.
- El cliente OAuth de Google vive en Secrets Manager (`SecretoGoogleArn`); la instancia lo lee al actualizar.
- **Respaldos:** snapshot diario del disco (DLM, 7 días) **y** copia de Postgres **cada hora** al bucket privado
  `BucketRespaldosNombre` (`respaldo.sh` + `academia-respaldo.timer`; versionado, 35 días). Pérdida máxima: ~1 hora.
- El modo queda guardado en SSM (`/academia-minimo/academia-minimo/modo`): desplegar sin `--modo` lo conserva.

**Pasar la demo a producción (una vez):**

```bash
# 1) Infraestructura nueva (secreto de Google y bucket de respaldos), todavía en demo
infra/aws/minimo/desplegar.sh --superadmin <correo> --si

# 2) Cargar el cliente de Google. En TU terminal (no en un chat): el secreto no se muestra ni queda en el historial
ARN="$(aws cloudformation describe-stacks --stack-name academia-minimo --region us-east-2 \
  --query "Stacks[0].Outputs[?OutputKey=='SecretoGoogleArn'].OutputValue" --output text)"
read -r -p "ID de cliente: " GID; read -rs -p "Secreto de cliente: " GSEC; echo
aws secretsmanager put-secret-value --region us-east-2 --secret-id "$ARN" \
  --secret-string "$(jq -n --arg i "$GID" --arg s "$GSEC" '{client_id:$i, client_secret:$s}')" >/dev/null && echo "Guardado."
unset GID GSEC

# 3) Pasar a producción y borrar los datos ficticios de la demo (pide escribir «borrar datos» salvo --si)
infra/aws/minimo/desplegar.sh --superadmin <correo> --modo produccion --borrar-datos
```

Si el secreto de Google está vacío, el paso 3 se detiene **antes** de tocar la instancia. La URI de redirección
autorizada del cliente tiene que ser `https://academy.lobueno.co/api/auth/callback/google`.

**Actualizar después:** `infra/aws/minimo/desplegar.sh --superadmin <correo> --si` (conserva el modo y los datos).

**Restaurar la copia horaria:** ver la cabecera de `infra/aws/minimo/respaldo.sh`.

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
| `SUPERADMIN_EMAIL` | sí | |
| `CONTACTOS_SOPORTE` | sí (no en la demo) | `"Nombre <correo>; Nombre <correo>"`. Lo ve la gente en los mensajes de ayuda; sin la variable se muestran solo los nombres. Va por `--contactos` en `desplegar.sh` |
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
