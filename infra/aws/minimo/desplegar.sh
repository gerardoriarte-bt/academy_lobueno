#!/usr/bin/env bash
# Despliegue de Academy LoBueno en UNA EC2 + CloudFront (demo o producción mínima; ver docs/deploy-aws.md).
# Alternativa barata al despliegue completo (infra/aws/desplegar.sh).
#
#   infra/aws/minimo/desplegar.sh --superadmin <tu-correo> --plan   # solo muestra qué haría (change set temporal)
#   infra/aws/minimo/desplegar.sh --superadmin <tu-correo>          # crea o actualiza (pide confirmación; --si la omite)
#   opciones: --tipo t4g.small|t4g.medium|t4g.large  --region us-east-2  --vpc vpc-… --subred subnet-…
#   --modo demo|produccion   demo: login de pruebas y datos ficticios. produccion: imagen SIN login de pruebas,
#                            login con Google (el secreto SecretoGoogleArn tiene que estar cargado) y sin datos
#                            ficticios. Sin --modo se conserva el modo actual (al crear: demo).
#   --borrar-datos           SOLO con --modo produccion en una actualización: borra la base y las capturas
#                            (los datos ficticios de la demo) antes de arrancar. Pide confirmación escrita.
#
# Qué hace: verifica prerrequisitos -> crea el repo de ECR si falta -> construye y sube la imagen demo
# (tag demo-<sha>) -> crea o actualiza el stack academia-minimo -> en una ACTUALIZACIÓN, manda por SSM
# "baja la imagen, migra, siembra y reinicia" a la instancia. Al crear, muestra la contraseña UNA vez.
# --superadmin es obligatorio; --contactos "Nombre <correo>; Nombre <correo>" (soporte, al actualizar). Ninguno se guarda en el repo.
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$DIR/../../.." && pwd)"
# shellcheck source=_comun.sh
. "$DIR/_comun.sh"
PLANTILLA="$DIR/academia-minimo.yaml"
REPO_ECR="${REPO_ECR:-academia-lobueno}"

SUPERADMIN=""; CONTACTOS="${CONTACTOS_SOPORTE:-}"; PUBLICA=""; MODO=""; BORRAR_DATOS=0; DOMINIO="${DOMINIO:-}"; CERT_CF="${CERT_CF:-}"; TIPO=""; VPC_ID="${VPC_ID:-}"; SUBRED="${SUBRED:-}"; SOLO_PLAN=0; SI=0
uso() { sed -n '2,17p' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }
while [ $# -gt 0 ]; do
  case "$1" in
    --superadmin) SUPERADMIN="${2:-}"; shift 2 ;;
    --contactos) CONTACTOS="${2:-}"; shift 2 ;;
    --tipo) TIPO="${2:-}"; shift 2 ;;
    --dominio) DOMINIO="${2:-}"; shift 2 ;;
    --publica) PUBLICA=1; shift ;;
    --modo) MODO="${2:-}"; shift 2 ;;
    --borrar-datos) BORRAR_DATOS=1; shift ;;
    --privada) PUBLICA=0; shift ;;
    --certificado-cf) CERT_CF="${2:-}"; shift 2 ;;
    --region) REGION="${2:-}"; shift 2 ;;
    --vpc) VPC_ID="${2:-}"; shift 2 ;;
    --subred) SUBRED="${2:-}"; shift 2 ;;
    --plan) SOLO_PLAN=1; shift ;;
    --si) SI=1; shift ;;
    -h|--help) uso 0 ;;
    *) echo "Opción desconocida: $1" >&2; uso 1 ;;
  esac
done

# ---------------------------------------------------------------- prerrequisitos
[ -n "$SUPERADMIN" ] || error "Falta --superadmin <correo> (obligatorio; no se guarda en el repositorio)."
[[ "$SUPERADMIN" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || error "--superadmin no parece un correo válido."
case "$MODO" in ""|demo|produccion) ;; *) error "--modo tiene que ser demo o produccion." ;; esac
command -v git >/dev/null || error "Falta git."
command -v jq >/dev/null || error "Falta jq."
iniciar_aws
if [ "$SOLO_PLAN" = 0 ]; then
  command -v docker >/dev/null || error "Falta Docker."
  docker info >/dev/null 2>&1 || error "Docker no está corriendo."
fi
"$DIR/sincronizar-compose.sh" --verificar

info "Perfil '$AWS_PROFILE', región $REGION, cuenta $CUENTA, stack $STACK"
EXISTE_STACK=0
if existe_stack; then
  EXISTE_STACK=1
  ESTADO="$(estado_stack)"
  case "$ESTADO" in
    REVIEW_IN_PROGRESS) EXISTE_STACK=0 ;;
    ROLLBACK_COMPLETE)
      echo "El stack $STACK quedó en ROLLBACK_COMPLETE (una creación anterior falló) y no se puede actualizar: hay que borrarlo."
      if [ "$SOLO_PLAN" = 1 ]; then error "Bórralo con: aws cloudformation delete-stack --stack-name $STACK"; fi
      if [ "$SI" != 1 ]; then read -r -p "¿Borrarlo ahora? Escribe 'si': " R; [ "$R" = "si" ] || error "Cancelado."; fi
      aws cloudformation delete-stack --stack-name "$STACK"
      aws cloudformation wait stack-delete-complete --stack-name "$STACK"
      EXISTE_STACK=0 ;;
    *_IN_PROGRESS) error "El stack está en $ESTADO. Espera a que termine." ;;
  esac
fi

# Valores que NO deben cambiar en una actualización (cambiarlos reemplazaría la instancia y perdería los datos).
if [ "$EXISTE_STACK" = 1 ]; then
  [ -n "$TIPO" ] || TIPO="$(parametro TipoInstancia)"
  VPC_ID="$(parametro VpcId)"; SUBRED="$(parametro SubnetId)"; AMI="$(parametro AmiId)"
  INSTANCIA="$(salida InstanciaId)"
  if [ "$SOLO_PLAN" = 0 ] && [ "$(estado_instancia "$INSTANCIA")" != "running" ]; then
    error "La instancia $INSTANCIA no está encendida. Corre infra/aws/minimo/encender.sh y vuelve a intentar."
  fi
else
  [ -n "$TIPO" ] || TIPO="t4g.small"
  if [ -z "$VPC_ID" ]; then
    VPC_ID="$(aws ec2 describe-vpcs --filters Name=isDefault,Values=true --query 'Vpcs[0].VpcId' --output text)"
    [ "$VPC_ID" != "None" ] || error "No hay VPC por defecto en $REGION. Pasa --vpc y --subred."
  fi
  if [ -z "$SUBRED" ]; then
    AZS="$(aws ec2 describe-instance-type-offerings --location-type availability-zone \
      --filters Name=instance-type,Values="$TIPO" --query 'InstanceTypeOfferings[].Location' --output text | tr '\t' ',')"
    [ -n "$AZS" ] || error "El tipo $TIPO no está disponible en $REGION."
    SUBRED="$(aws ec2 describe-subnets --filters Name=vpc-id,Values="$VPC_ID" Name=default-for-az,Values=true \
      Name=availability-zone,Values="$AZS" --query 'Subnets[0].SubnetId' --output text)"
    [ -n "$SUBRED" ] && [ "$SUBRED" != "None" ] || error "No encontré una subred por defecto con $TIPO. Pasa --subred."
  fi
  AMI="$(aws ssm get-parameter --name /aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64 \
    --query Parameter.Value --output text)"
fi
PREFIJO_CF="$(aws ec2 describe-managed-prefix-lists --filters Name=prefix-list-name,Values=com.amazonaws.global.cloudfront.origin-facing \
  --query 'PrefixLists[0].PrefixListId' --output text)"
[ -n "$PREFIJO_CF" ] && [ "$PREFIJO_CF" != "None" ] || error "No encontré la prefix list de CloudFront en $REGION."

# Modo: se guarda en SSM para que una actualización sin --modo nunca devuelva producción a demo.
PARAM_MODO="/academia-minimo/$STACK/modo"
MODO_ACTUAL="$(aws ssm get-parameter --name "$PARAM_MODO" --query Parameter.Value --output text 2>/dev/null || echo demo)"
[ "$EXISTE_STACK" = 1 ] || MODO_ACTUAL=demo
[ -n "$MODO" ] || MODO="$MODO_ACTUAL"
if [ "$EXISTE_STACK" = 0 ] && [ "$MODO" = produccion ]; then
  error "Un stack nuevo arranca en demo (el secreto de Google nace con él). Créalo sin --modo, carga el secreto y vuelve a desplegar con --modo produccion."
fi
if [ "$BORRAR_DATOS" = 1 ] && { [ "$MODO" != produccion ] || [ "$EXISTE_STACK" = 0 ]; }; then
  error "--borrar-datos solo se usa con --modo produccion al actualizar un stack existente."
fi
if [ "$MODO" = produccion ] && [ "$PUBLICA" = 1 ]; then error "--publica es solo para la demo."; fi

if [ "$MODO" = produccion ]; then TAG="prod-$(git -C "$RAIZ" rev-parse --short=7 HEAD)"; else TAG="demo-$(git -C "$RAIZ" rev-parse --short=7 HEAD)"; fi
if [ -n "$(git -C "$RAIZ" status --porcelain)" ]; then
  echo "AVISO: hay cambios sin commitear; la imagen $TAG no los representa del todo." >&2
fi
URI="$CUENTA.dkr.ecr.$REGION.amazonaws.com/$REPO_ECR"

# Dominio propio: si no se pasa y el stack existe, se conserva el que tenía.
if [ -z "$DOMINIO" ] && [ "$EXISTE_STACK" = 1 ]; then
  DOMINIO="$(aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Parameters[?ParameterKey=='Dominio'].ParameterValue" --output text 2>/dev/null | sed 's/^None$//')"
  CERT_CF="$(aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Parameters[?ParameterKey=='CertificadoCloudFrontArn'].ParameterValue" --output text 2>/dev/null | sed 's/^None$//')"
fi
if [ -n "$DOMINIO" ]; then
  [ -n "$CERT_CF" ] || error "Con --dominio hace falta --certificado-cf (ARN de ACM en us-east-1)."
  ESTADO_CF="$(aws acm describe-certificate --region us-east-1 --certificate-arn "$CERT_CF" --query Certificate.Status --output text 2>/dev/null)" \
    || error "No encontré el certificado en us-east-1: $CERT_CF"
  [ "$ESTADO_CF" = "ISSUED" ] || error "El certificado está en estado $ESTADO_CF (tiene que estar ISSUED)."
fi

PARAMETROS=(
  "Dominio=$DOMINIO" "CertificadoCloudFrontArn=$CERT_CF"
  "TipoInstancia=$TIPO" "ImagenTag=$TAG" "RepositorioEcr=$REPO_ECR" "SuperadminEmail=$SUPERADMIN"
  "VpcId=$VPC_ID" "SubnetId=$SUBRED" "AmiId=$AMI" "PrefijoCloudFrontId=$PREFIJO_CF"
)

# ---------------------------------------------------------------- plan (change set sin ejecutar)
if [ "$SOLO_PLAN" = 1 ]; then
  info "PLAN (no se crea ni se cambia nada; solo un change set temporal que se borra al final)"
  TIPO_CS=CREATE; [ "$EXISTE_STACK" = 1 ] && TIPO_CS=UPDATE
  CS="plan-$(date +%s)"
  PARAMS_JSON=""
  for p in "${PARAMETROS[@]}"; do PARAMS_JSON+="$(printf '{"ParameterKey":"%s","ParameterValue":"%s"},' "${p%%=*}" "${p#*=}")"; done
  aws cloudformation create-change-set --stack-name "$STACK" --change-set-name "$CS" --change-set-type "$TIPO_CS" \
    --template-body "file://$PLANTILLA" --capabilities CAPABILITY_IAM \
    --parameters "[${PARAMS_JSON%,}]" --output text --query Id >/dev/null
  aws cloudformation wait change-set-create-complete --stack-name "$STACK" --change-set-name "$CS" 2>/dev/null || true
  aws cloudformation describe-change-set --stack-name "$STACK" --change-set-name "$CS" \
    --query 'Changes[].ResourceChange.{Accion:Action,Recurso:LogicalResourceId,Tipo:ResourceType,Reemplazo:Replacement}' --output table
  aws cloudformation delete-change-set --stack-name "$STACK" --change-set-name "$CS"
  [ "$TIPO_CS" = CREATE ] && aws cloudformation delete-stack --stack-name "$STACK" # queda en REVIEW_IN_PROGRESS vacío
  EXTRA=""; [ "$EXISTE_STACK" = 1 ] && EXTRA=" y, por ser actualización, el reinicio de la app por SSM"
  info "Además se haría: crear el repo ECR '$REPO_ECR' si falta, build y push de $URI:$TAG$EXTRA."
  exit 0
fi

# ---------------------------------------------------------------- confirmación
cat <<EOF

Se va a hacer lo siguiente (cuenta $CUENTA, región $REGION, perfil $AWS_PROFILE):
  - Repositorio ECR:  $REPO_ECR (se crea si falta)
  - Modo:             $MODO$( [ "$MODO" != "$MODO_ACTUAL" ] && echo " (CAMBIA desde $MODO_ACTUAL)" )
  - Imagen:           $URI:$TAG ($( [ "$MODO" = produccion ] && echo 'SIN login de pruebas' || echo 'DEMO, con login de pruebas' ); linux/arm64)$( [ "$BORRAR_DATOS" = 1 ] && printf '\n  - BORRAR DATOS:     se borran la base y las capturas de la instancia antes de arrancar (no hay vuelta atrás)' )
  - Stack:            $STACK ($( [ "$EXISTE_STACK" = 1 ] && echo 'se ACTUALIZA y se reinicia la app por SSM' || echo "se CREA: EC2 $TIPO, EBS 20 GB, IP elástica, CloudFront, 4 secretos, snapshots" ))
  - Superadmin:       el correo que pasaste en --superadmin (no queda en el repo)
Esto genera costos en AWS (unos 20 USD/mes encendida; ver docs/deploy-aws.md).
EOF
if [ "$SI" != 1 ]; then
  read -r -p "¿Continuar? Escribe 'si' para confirmar: " RESP
  [ "$RESP" = "si" ] || error "Cancelado."
  if [ "$BORRAR_DATOS" = 1 ]; then
    read -r -p "Para BORRAR la base y las capturas escribe 'borrar datos': " RESP
    [ "$RESP" = "borrar datos" ] || error "Cancelado."
  fi
fi

# ---------------------------------------------------------------- ECR, build y push
if ! aws ecr describe-repositories --repository-names "$REPO_ECR" >/dev/null 2>&1; then
  info "Creando el repositorio ECR $REPO_ECR"
  aws ecr create-repository --repository-name "$REPO_ECR" --image-scanning-configuration scanOnPush=true \
    --encryption-configuration encryptionType=AES256 >/dev/null
  aws ecr put-lifecycle-policy --repository-name "$REPO_ECR" --lifecycle-policy-text \
    '{"rules":[{"rulePriority":1,"description":"conservar las ultimas 10","selection":{"tagStatus":"any","countType":"imageCountMoreThan","countNumber":10},"action":{"type":"expire"}}]}' >/dev/null
fi
if aws ecr describe-images --repository-name "$REPO_ECR" --image-ids imageTag="$TAG" >/dev/null 2>&1; then
  info "La imagen $TAG ya está en ECR: no se vuelve a construir"
else
  info "Construyendo la imagen $TAG (linux/arm64)"
  if [ "$MODO" = produccion ]; then
    docker build --platform linux/arm64 -t "$URI:$TAG" "$RAIZ"
  else
    docker build --platform linux/arm64 --build-arg AUTH_TEST_PROVIDER=1 -t "$URI:$TAG" "$RAIZ"
  fi
  aws ecr get-login-password | docker login --username AWS --password-stdin "$CUENTA.dkr.ecr.$REGION.amazonaws.com"
  docker push "$URI:$TAG"
fi

# ---------------------------------------------------------------- stack
info "Desplegando el stack $STACK (la primera vez tarda unos 10 a 15 minutos: CloudFront y el arranque de la instancia)"
aws cloudformation deploy --stack-name "$STACK" --template-file "$PLANTILLA" --capabilities CAPABILITY_IAM \
  --no-fail-on-empty-changeset --tags "app=academia" "entorno=minimo" \
  --parameter-overrides "${PARAMETROS[@]}"

INSTANCIA="$(salida InstanciaId)"
URL="$(salida UrlApp)"
CMD_CLAVE="$(salida ComandoClave)"
SECRETO_GOOGLE="$(salida SecretoGoogleArn)"
BUCKET_RESPALDOS="$(salida BucketRespaldosNombre)"

if [ "$MODO" = produccion ]; then
  # Antes de tocar la instancia: el cliente de Google tiene que estar cargado (no se muestra).
  aws secretsmanager get-secret-value --secret-id "$SECRETO_GOOGLE" --query SecretString --output text \
    | jq -e '(.client_id // "" | length) > 0 and (.client_secret // "" | length) > 0' >/dev/null \
    || error "El secreto de Google ($SECRETO_GOOGLE) está vacío. Cárgalo (docs/deploy-aws.md, Producción mínima) y vuelve a correr. La instancia no se tocó."
fi

if [ "$EXISTE_STACK" = 1 ]; then
  info "Actualizando la app en la instancia $INSTANCIA por SSM (baja la imagen, migra, siembra y reinicia)"
  for _ in $(seq 1 24); do
    [ "$(aws ssm describe-instance-information --filters "Key=InstanceIds,Values=$INSTANCIA" --query 'InstanceInformationList[0].PingStatus' --output text)" = "Online" ] && break
    sleep 5
  done
  # La URL pública vive en el .env de la instancia (la escribió el arranque): se alinea con el dominio actual.
  URL_NUEVA="$(aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='UrlApp'].OutputValue" --output text)"
  CMD_URL="sed -i 's#^URL_PUBLICA=.*#URL_PUBLICA=$URL_NUEVA#' /opt/academia/.env"
  # El compose de la instancia lo escribió el arranque: se reemplaza por el del repo en cada actualización.
  CMD_COMPOSE="echo $(base64 < "$RAIZ/infra/aws/minimo/compose.yaml" | tr -d '\n') | base64 -d > /opt/academia/compose.yaml"
  # Demo pública (sin contraseña) si se pidió con --publica / --privada; si no, se deja como está.
  CMD_PUBLICA="true"
  [ "$PUBLICA" = 1 ] && CMD_PUBLICA="grep -q '^DEMO_PUBLICA=' /opt/academia/.env && sed -i 's/^DEMO_PUBLICA=.*/DEMO_PUBLICA=1/' /opt/academia/.env || echo DEMO_PUBLICA=1 >> /opt/academia/.env"
  [ "$PUBLICA" = 0 ] && CMD_PUBLICA="sed -i '/^DEMO_PUBLICA=/d' /opt/academia/.env"
  # Soporte que ve la gente (--contactos o CONTACTOS_SOPORTE): se escribe en el .env de la instancia, nunca en el repo.
  CMD_CONTACTOS="true"
  if [ -n "$CONTACTOS" ]; then
    LINEA_B64="$(printf 'CONTACTOS_SOPORTE="%s"\n' "$CONTACTOS" | base64 | tr -d '\n')"
    CMD_CONTACTOS="sed -i '/^CONTACTOS_SOPORTE=/d' /opt/academia/.env && echo $LINEA_B64 | base64 -d >> /opt/academia/.env"
  fi
  # Scripts del repo: actualizar.sh (modo) y respaldo.sh (copia horaria de Postgres a S3, timer de systemd).
  b64() { base64 < "$1" | tr -d '\n'; }
  CMD_SCRIPTS="echo $(b64 "$DIR/actualizar.sh") | base64 -d > /opt/academia/actualizar.sh && chmod 700 /opt/academia/actualizar.sh && echo $(b64 "$DIR/respaldo.sh") | base64 -d > /opt/academia/respaldo.sh && chmod 700 /opt/academia/respaldo.sh"
  CMD_CONF="cd /opt/academia && sed -i '/^SECRETO_GOOGLE=/d;/^BUCKET_RESPALDOS=/d' instancia.conf && printf \"SECRETO_GOOGLE='%s'\\nBUCKET_RESPALDOS='%s'\\n\" '$SECRETO_GOOGLE' '$BUCKET_RESPALDOS' >> instancia.conf"
  UNIDAD_SVC="$(printf '[Unit]\nDescription=Copia de Postgres de Academy LoBueno a S3\nAfter=docker.service\n\n[Service]\nType=oneshot\nExecStart=/opt/academia/respaldo.sh\n' | base64 | tr -d '\n')"
  UNIDAD_TMR="$(printf '[Unit]\nDescription=Copia horaria de Postgres de Academy LoBueno\n\n[Timer]\nOnCalendar=hourly\nRandomizedDelaySec=300\nPersistent=true\n\n[Install]\nWantedBy=timers.target\n' | base64 | tr -d '\n')"
  CMD_TIMER="echo $UNIDAD_SVC | base64 -d > /etc/systemd/system/academia-respaldo.service && echo $UNIDAD_TMR | base64 -d > /etc/systemd/system/academia-respaldo.timer && systemctl daemon-reload && systemctl enable --now academia-respaldo.timer"
  # Modo en el .env (el compose ya no fija las marcas de demo).
  if [ "$MODO" = produccion ]; then
    CMD_MODO="cd /opt/academia && sed -i '/^MODO=/d;/^MODO_DEMO=/d;/^AUTH_TEST_PROVIDER=/d;/^CONTENIDO_PENDIENTE_ABIERTO=/d;/^DEMO_PUBLICA=/d' .env && echo MODO=produccion >> .env"
  else
    CMD_MODO="cd /opt/academia && sed -i '/^MODO=/d;/^MODO_DEMO=/d;/^AUTH_TEST_PROVIDER=/d;/^CONTENIDO_PENDIENTE_ABIERTO=/d;/^AUTH_GOOGLE_ID=/d;/^AUTH_GOOGLE_SECRET=/d' .env && printf 'MODO=demo\\nMODO_DEMO=1\\nAUTH_TEST_PROVIDER=1\\nCONTENIDO_PENDIENTE_ABIERTO=1\\n' >> .env"
  fi
  # Borrar datos (solo producción, pedido explícito): base y capturas de la demo. Corre ANTES de actualizar.
  CMD_BORRAR="true"
  [ "$BORRAR_DATOS" = 1 ] && CMD_BORRAR="cd /opt/academia && docker compose down && docker volume rm -f academia_pgdata academia_miniodata && echo 'Datos borrados: base y capturas.'"
  COMANDOS="$(for c in "$CMD_URL" "$CMD_COMPOSE" "$CMD_SCRIPTS" "$CMD_CONF" "$CMD_MODO" "$CMD_PUBLICA" "$CMD_CONTACTOS" "$CMD_BORRAR" "/opt/academia/actualizar.sh" "$CMD_TIMER"; do printf '%s' "$c" | jq -Rs .; done | jq -s -c '{commands: .}')"
  ID_CMD="$(aws ssm send-command --instance-ids "$INSTANCIA" --document-name AWS-RunShellScript \
    --parameters "$COMANDOS" --timeout-seconds 900 --query Command.CommandId --output text)"
  ESTADO_CMD="InProgress"
  for _ in $(seq 1 180); do
    ESTADO_CMD="$(aws ssm get-command-invocation --command-id "$ID_CMD" --instance-id "$INSTANCIA" --query Status --output text 2>/dev/null || echo Pending)"
    case "$ESTADO_CMD" in Pending|InProgress|Delayed) sleep 5 ;; *) break ;; esac
  done
  aws ssm get-command-invocation --command-id "$ID_CMD" --instance-id "$INSTANCIA" --query StandardOutputContent --output text | tail -n 15
  [ "$ESTADO_CMD" = "Success" ] || {
    aws ssm get-command-invocation --command-id "$ID_CMD" --instance-id "$INSTANCIA" --query StandardErrorContent --output text | tail -n 20 >&2
    error "La actualización por SSM terminó en estado $ESTADO_CMD. Mira el log en la instancia: $(salida ComandoSesion)"
  }
fi

aws ssm put-parameter --name "$PARAM_MODO" --value "$MODO" --type String --overwrite >/dev/null
esperar_salud "$URL" || true
echo
info "Listo ($MODO): $URL"
if [ "$MODO" = produccion ]; then
  echo "    Se entra con Google. Respaldos: snapshot diario del disco + copia horaria de Postgres en s3://$BUCKET_RESPALDOS/postgres/"
elif [ "$EXISTE_STACK" = 0 ]; then
  echo "    Entra con cualquier usuario y la contraseña de la demo (el navegador la pide)."
  echo
  echo "    CONTRASEÑA DE LA DEMO (se muestra UNA sola vez; guárdala ahora): $(eval "$CMD_CLAVE")"
else
  echo "    Demo. La contraseña ya se mostró al crear. Para verla: $CMD_CLAVE"
fi
echo "    Apagar (pagas solo disco e IP): infra/aws/minimo/apagar.sh   |   Encender: infra/aws/minimo/encender.sh"
