#!/usr/bin/env bash
# Despliegue de Academy LoBueno en AWS (D16). Idempotente: se puede correr varias veces.
#
#   AWS_PROFILE=default infra/aws/desplegar.sh --entorno staging --dominio staging.ejemplo.com --certificado arn:aws:acm:...
#   infra/aws/desplegar.sh --entorno prod    --dominio academia.ejemplo.com --certificado arn:aws:acm:...
#   infra/aws/desplegar.sh --entorno demo                       # sin dominio: CloudFront, sin certificado
#   infra/aws/desplegar.sh --entorno staging --dominio ... --certificado ... --plan   # solo muestra qué haría
#
# Qué hace: verifica prerrequisitos -> crea el repo de ECR -> build y push (tag = SHA corto de git)
# -> despliega o actualiza el stack de CloudFormation -> corre las migraciones como tarea única y
# espera -> (demo) carga los datos ficticios -> actualiza el servicio y espera a que quede estable.
# Antes de crear o cambiar algo pide confirmación (salvo --si).
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PLANTILLA="$RAIZ/infra/aws/academia.yaml"
REPO_ECR="${REPO_ECR:-academia-lobueno}"

ENTORNO=""; DOMINIO=""; CERTIFICADO=""; SUPERADMIN="${SUPERADMIN_EMAIL:-}"; CONTACTOS="${CONTACTOS_SOPORTE:-}"
REGION="${AWS_REGION:-${AWS_DEFAULT_REGION:-us-east-2}}"
VPC_ID="${VPC_ID:-}"; SUBREDES="${SUBREDES:-}"
SOLO_PLAN=0; SI=0
export AWS_PROFILE="${AWS_PROFILE:-default}"
export AWS_PAGER=""

uso() { sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }
error() { echo "ERROR: $*" >&2; exit 1; }
info() { echo "==> $*"; }

while [ $# -gt 0 ]; do
  case "$1" in
    --entorno) ENTORNO="${2:-}"; shift 2 ;;
    --dominio) DOMINIO="${2:-}"; shift 2 ;;
    --certificado) CERTIFICADO="${2:-}"; shift 2 ;;
    --superadmin) SUPERADMIN="${2:-}"; shift 2 ;;
    --contactos) CONTACTOS="${2:-}"; shift 2 ;;
    --region) REGION="${2:-}"; shift 2 ;;
    --vpc) VPC_ID="${2:-}"; shift 2 ;;
    --subredes) SUBREDES="${2:-}"; shift 2 ;;
    --plan) SOLO_PLAN=1; shift ;;
    --si) SI=1; shift ;;
    -h|--help) uso 0 ;;
    *) echo "Opción desconocida: $1" >&2; uso 1 ;;
  esac
done
export AWS_REGION="$REGION" AWS_DEFAULT_REGION="$REGION"

case "$ENTORNO" in staging|prod|demo) ;; *) error "Falta --entorno staging|prod|demo" ;; esac
STACK="academia-$ENTORNO"

# ---------------------------------------------------------------- prerrequisitos
info "Verificando prerrequisitos (perfil '$AWS_PROFILE', región $REGION)"
command -v aws >/dev/null || error "Falta AWS CLI v2."
command -v docker >/dev/null || error "Falta Docker."
command -v git >/dev/null || error "Falta git."
docker info >/dev/null 2>&1 || error "Docker no está corriendo."
CUENTA="$(aws sts get-caller-identity --query Account --output text 2>/dev/null)" \
  || error "No hay credenciales válidas para el perfil '$AWS_PROFILE'. Configúralo con 'aws configure --profile $AWS_PROFILE' (o 'aws sso login'); no pegues claves en chats."
[ -n "$SUPERADMIN" ] || error "Falta --superadmin <correo> (o SUPERADMIN_EMAIL)."
[ -n "$CONTACTOS" ] || error 'Falta --contactos "Nombre <correo>; Nombre <correo>" (o CONTACTOS_SOPORTE): es el soporte que ve la gente.'

if [ "$ENTORNO" != "demo" ] && [ -z "$DOMINIO" ]; then
  error "staging y prod necesitan --dominio y --certificado (solo la demo puede ir sin dominio, con CloudFront)."
fi
if [ -n "$DOMINIO" ]; then
  [ -n "$CERTIFICADO" ] || error "Con --dominio hace falta --certificado (ARN de ACM en $REGION)."
  ESTADO_CERT="$(aws acm describe-certificate --certificate-arn "$CERTIFICADO" --query Certificate.Status --output text 2>/dev/null)" \
    || error "El certificado no existe en $REGION: $CERTIFICADO"
  [ "$ESTADO_CERT" = "ISSUED" ] || error "El certificado está en estado $ESTADO_CERT (tiene que estar ISSUED: valida el DNS en ACM)."
else
  CERTIFICADO=""
fi

if [ -z "$VPC_ID" ]; then
  VPC_ID="$(aws ec2 describe-vpcs --filters Name=isDefault,Values=true --query 'Vpcs[0].VpcId' --output text)"
  [ "$VPC_ID" != "None" ] || error "No hay VPC por defecto en $REGION. Pasa --vpc y --subredes."
fi
if [ -z "$SUBREDES" ]; then
  SUBREDES="$(aws ec2 describe-subnets --filters Name=vpc-id,Values="$VPC_ID" Name=default-for-az,Values=true \
    --query 'Subnets[].SubnetId' --output text | tr '\t' ',')"
fi
[ "$(echo "$SUBREDES" | tr ',' '\n' | grep -c .)" -ge 2 ] || error "Se necesitan al menos 2 subredes en zonas distintas (--subredes a,b)."

PREFIJO_CF=""
if [ -z "$DOMINIO" ]; then
  PREFIJO_CF="$(aws ec2 describe-managed-prefix-lists --filters Name=prefix-list-name,Values=com.amazonaws.global.cloudfront.origin-facing \
    --query 'PrefixLists[0].PrefixListId' --output text)"
  [ -n "$PREFIJO_CF" ] && [ "$PREFIJO_CF" != "None" ] || error "No encontré la prefix list de CloudFront en $REGION."
fi

SHA="$(git -C "$RAIZ" rev-parse --short=7 HEAD)"
TAG="$SHA"; [ "$ENTORNO" = "demo" ] && TAG="demo-$SHA"
if [ -n "$(git -C "$RAIZ" status --porcelain)" ]; then
  echo "AVISO: hay cambios sin commitear; la imagen $TAG no los representa del todo." >&2
fi
URI="$CUENTA.dkr.ecr.$REGION.amazonaws.com/$REPO_ECR"

EXISTE_STACK=0
aws cloudformation describe-stacks --stack-name "$STACK" >/dev/null 2>&1 && EXISTE_STACK=1

PARAMETROS=(
  "Entorno=$ENTORNO" "VpcId=$VPC_ID" "SubnetIds=$SUBREDES" "RepositorioEcr=$REPO_ECR" "ImagenTag=$TAG"
  "Dominio=$DOMINIO" "CertificadoAcmArn=$CERTIFICADO" "PrefijoCloudFrontId=$PREFIJO_CF"
  "SuperadminEmail=$SUPERADMIN" "ContactosSoporte=$CONTACTOS"
)

# ---------------------------------------------------------------- plan (change set sin ejecutar)
if [ "$SOLO_PLAN" = 1 ]; then
  info "PLAN (no se crea ni se cambia nada; solo un change set temporal que se borra al final)"
  TIPO=CREATE; [ "$EXISTE_STACK" = 1 ] && TIPO=UPDATE
  CS="plan-$(date +%s)"
  PARAMS_JSON=""
  for p in "${PARAMETROS[@]}"; do PARAMS_JSON+="$(printf '{"ParameterKey":"%s","ParameterValue":"%s"},' "${p%%=*}" "${p#*=}")"; done
  aws cloudformation create-change-set --stack-name "$STACK" --change-set-name "$CS" --change-set-type "$TIPO" \
    --template-body "file://$PLANTILLA" --capabilities CAPABILITY_IAM \
    --parameters "[${PARAMS_JSON%,}]" --output text --query Id >/dev/null
  aws cloudformation wait change-set-create-complete --stack-name "$STACK" --change-set-name "$CS" 2>/dev/null || true
  aws cloudformation describe-change-set --stack-name "$STACK" --change-set-name "$CS" \
    --query 'Changes[].ResourceChange.{Accion:Action,Recurso:LogicalResourceId,Tipo:ResourceType,Reemplazo:Replacement}' --output table
  aws cloudformation delete-change-set --stack-name "$STACK" --change-set-name "$CS"
  [ "$TIPO" = CREATE ] && aws cloudformation delete-stack --stack-name "$STACK" # queda en REVIEW_IN_PROGRESS vacío
  info "Además se haría: crear el repo ECR '$REPO_ECR' si falta, build y push de $URI:$TAG, migraciones y actualización del servicio."
  exit 0
fi

# ---------------------------------------------------------------- confirmación
cat <<EOF

Se va a hacer lo siguiente (cuenta $CUENTA, región $REGION, perfil $AWS_PROFILE):
  - Repositorio ECR:  $REPO_ECR (se crea si falta)
  - Imagen:           $URI:$TAG $( [ "$ENTORNO" = demo ] && echo '(IMAGEN DEMO: con login de pruebas)' || echo '(sin login de pruebas)')
  - Stack:            $STACK ($( [ "$EXISTE_STACK" = 1 ] && echo 'se ACTUALIZA' || echo 'se CREA: RDS, ECS, ALB, S3, secretos...' ))
  - URL:              $( [ -n "$DOMINIO" ] && echo "https://$DOMINIO (ALB + ACM)" || echo 'CloudFront (*.cloudfront.net)')
  - Después:          migraciones$( [ "$ENTORNO" = demo ] && echo ' + datos ficticios de la demo') y actualización del servicio
Esto genera costos en AWS.
EOF
if [ "$SI" != 1 ]; then
  read -r -p "¿Continuar? Escribe 'si' para confirmar: " RESP
  [ "$RESP" = "si" ] || error "Cancelado."
fi

# ---------------------------------------------------------------- ECR, build y push
if ! aws ecr describe-repositories --repository-names "$REPO_ECR" >/dev/null 2>&1; then
  info "Creando el repositorio ECR $REPO_ECR"
  aws ecr create-repository --repository-name "$REPO_ECR" --image-scanning-configuration scanOnPush=true \
    --encryption-configuration encryptionType=AES256 >/dev/null
  aws ecr put-lifecycle-policy --repository-name "$REPO_ECR" --lifecycle-policy-text \
    '{"rules":[{"rulePriority":1,"description":"conservar las ultimas 20","selection":{"tagStatus":"any","countType":"imageCountMoreThan","countNumber":20},"action":{"type":"expire"}}]}' >/dev/null
fi
if aws ecr describe-images --repository-name "$REPO_ECR" --image-ids imageTag="$TAG" >/dev/null 2>&1; then
  info "La imagen $TAG ya está en ECR: no se vuelve a construir"
else
  info "Construyendo la imagen $TAG (linux/arm64)"
  ARGS_BUILD=()
  [ "$ENTORNO" = "demo" ] && ARGS_BUILD+=(--build-arg AUTH_TEST_PROVIDER=1)
  docker build --platform linux/arm64 "${ARGS_BUILD[@]+"${ARGS_BUILD[@]}"}" -t "$URI:$TAG" "$RAIZ"
  aws ecr get-login-password | docker login --username AWS --password-stdin "$CUENTA.dkr.ecr.$REGION.amazonaws.com"
  docker push "$URI:$TAG"
fi

# ---------------------------------------------------------------- stack
info "Desplegando el stack $STACK (puede tardar 15 a 25 minutos la primera vez por RDS)"
aws cloudformation deploy --stack-name "$STACK" --template-file "$PLANTILLA" --capabilities CAPABILITY_IAM \
  --no-fail-on-empty-changeset --tags "app=academia" "entorno=$ENTORNO" \
  --parameter-overrides "${PARAMETROS[@]}"

salida() { aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
CLUSTER="$(salida Cluster)"; DEF_MIG="$(salida DefMigracion)"; SG="$(salida GrupoSeguridadTarea)"
PRIMERA_SUBRED="${SUBREDES%%,*}"

correr_tarea() { # $1 = descripción; resto = comando (opcional)
  local desc="$1"; shift
  local over=()
  if [ $# -gt 0 ]; then
    local cmd; cmd="$(printf '"%s",' "$@")"
    over=(--overrides "{\"containerOverrides\":[{\"name\":\"migracion\",\"command\":[${cmd%,}]}]}")
  fi
  info "$desc"
  local arn; arn="$(aws ecs run-task --cluster "$CLUSTER" --launch-type FARGATE --task-definition "$DEF_MIG" \
    --network-configuration "awsvpcConfiguration={subnets=[$PRIMERA_SUBRED],securityGroups=[$SG],assignPublicIp=ENABLED}" \
    "${over[@]+"${over[@]}"}" --query 'tasks[0].taskArn' --output text)"
  [ -n "$arn" ] && [ "$arn" != "None" ] || error "No se pudo lanzar la tarea."
  aws ecs wait tasks-stopped --cluster "$CLUSTER" --tasks "$arn"
  local codigo; codigo="$(aws ecs describe-tasks --cluster "$CLUSTER" --tasks "$arn" --query 'tasks[0].containers[0].exitCode' --output text)"
  if [ "$codigo" != "0" ]; then
    echo "Log: aws logs tail /academia/$ENTORNO --since 15m" >&2
    error "$desc falló (código de salida $codigo). No se actualiza el servicio."
  fi
}

correr_tarea "Corriendo las migraciones (tarea única)"
if [ "$ENTORNO" = "demo" ]; then
  correr_tarea "Cargando los datos ficticios de la demo" node --disable-warning=ExperimentalWarning --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/seed-demo.ts
fi

info "Actualizando el servicio y esperando a que quede estable"
aws ecs update-service --cluster "$CLUSTER" --service app --force-new-deployment >/dev/null
aws ecs wait services-stable --cluster "$CLUSTER" --services app

URL="$(salida UrlApp)"
echo
info "Listo: $URL"
[ -n "$DOMINIO" ] && echo "    Recuerda el DNS: CNAME $DOMINIO -> $(salida AlbDns)"
echo "    Secreto de Google (completar client_id y client_secret): $(salida SecretoGoogleArn)"
if [ "$ENTORNO" = "demo" ]; then
  ARN_DEMO="$(salida SecretoDemoArn)"
  CLAVE_DEMO_CMD="aws secretsmanager get-secret-value --secret-id $ARN_DEMO --query SecretString --output text"
  if [ "$EXISTE_STACK" = 0 ]; then
    echo
    echo "    CONTRASEÑA DE LA DEMO (se muestra UNA sola vez; guárdala ahora): $(eval "$CLAVE_DEMO_CMD")"
  else
    echo "    La contraseña de la demo ya se mostró al crearla. Para verla: $CLAVE_DEMO_CMD"
  fi
fi
