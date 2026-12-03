#!/usr/bin/env bash
# Despliegue de la DEMO MÍNIMA de Academy LoBueno (una EC2 + CloudFront; ver docs/deploy-aws.md).
# Alternativa barata al despliegue completo (infra/aws/desplegar.sh), solo para que los stakeholders revisen.
#
#   infra/aws/minimo/desplegar.sh --superadmin <tu-correo> --plan   # solo muestra qué haría (change set temporal)
#   infra/aws/minimo/desplegar.sh --superadmin <tu-correo>          # crea o actualiza (pide confirmación; --si la omite)
#   opciones: --tipo t4g.small|t4g.medium|t4g.large  --region us-east-2  --vpc vpc-… --subred subnet-…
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

SUPERADMIN=""; CONTACTOS="${CONTACTOS_SOPORTE:-}"; PUBLICA=""; DOMINIO="${DOMINIO:-}"; CERT_CF="${CERT_CF:-}"; TIPO=""; VPC_ID="${VPC_ID:-}"; SUBRED="${SUBRED:-}"; SOLO_PLAN=0; SI=0
uso() { sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }
while [ $# -gt 0 ]; do
  case "$1" in
    --superadmin) SUPERADMIN="${2:-}"; shift 2 ;;
    --contactos) CONTACTOS="${2:-}"; shift 2 ;;
    --tipo) TIPO="${2:-}"; shift 2 ;;
    --dominio) DOMINIO="${2:-}"; shift 2 ;;
    --publica) PUBLICA=1; shift ;;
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
command -v git >/dev/null || error "Falta git."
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

TAG="demo-$(git -C "$RAIZ" rev-parse --short=7 HEAD)"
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
  - Imagen DEMO:      $URI:$TAG (con login de pruebas; linux/arm64)
  - Stack:            $STACK ($( [ "$EXISTE_STACK" = 1 ] && echo 'se ACTUALIZA y se reinicia la app por SSM' || echo "se CREA: EC2 $TIPO, EBS 20 GB, IP elástica, CloudFront, 4 secretos, snapshots" ))
  - Superadmin:       el correo que pasaste en --superadmin (no queda en el repo)
Esto genera costos en AWS (unos 20 USD/mes encendida; ver docs/deploy-aws.md).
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
    '{"rules":[{"rulePriority":1,"description":"conservar las ultimas 10","selection":{"tagStatus":"any","countType":"imageCountMoreThan","countNumber":10},"action":{"type":"expire"}}]}' >/dev/null
fi
if aws ecr describe-images --repository-name "$REPO_ECR" --image-ids imageTag="$TAG" >/dev/null 2>&1; then
  info "La imagen $TAG ya está en ECR: no se vuelve a construir"
else
  info "Construyendo la imagen demo $TAG (linux/arm64)"
  docker build --platform linux/arm64 --build-arg AUTH_TEST_PROVIDER=1 -t "$URI:$TAG" "$RAIZ"
  aws ecr get-login-password | docker login --username AWS --password-stdin "$CUENTA.dkr.ecr.$REGION.amazonaws.com"
  docker push "$URI:$TAG"
fi

# ---------------------------------------------------------------- stack
info "Desplegando el stack $STACK (la primera vez tarda unos 10 a 15 minutos: CloudFront y el arranque de la instancia)"
aws cloudformation deploy --stack-name "$STACK" --template-file "$PLANTILLA" --capabilities CAPABILITY_IAM \
  --no-fail-on-empty-changeset --tags "app=academia" "entorno=demo-minima" \
  --parameter-overrides "${PARAMETROS[@]}"

INSTANCIA="$(salida InstanciaId)"
URL="$(salida UrlApp)"
CMD_CLAVE="$(salida ComandoClave)"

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
  ID_CMD="$(aws ssm send-command --instance-ids "$INSTANCIA" --document-name AWS-RunShellScript \
    --parameters "$(printf '{"commands":[%s,%s,%s,%s,"/opt/academia/actualizar.sh"]}' "$(printf '%s' "$CMD_URL" | jq -Rs .)" "$(printf '%s' "$CMD_COMPOSE" | jq -Rs .)" "$(printf '%s' "$CMD_PUBLICA" | jq -Rs .)" "$(printf '%s' "$CMD_CONTACTOS" | jq -Rs .)")" --timeout-seconds 900 --query Command.CommandId --output text)"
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

esperar_salud "$URL" || true
echo
info "Listo: $URL"
echo "    Entra con cualquier usuario y la contraseña de la demo (el navegador la pide)."
if [ "$EXISTE_STACK" = 0 ]; then
  echo
  echo "    CONTRASEÑA DE LA DEMO (se muestra UNA sola vez; guárdala ahora): $(eval "$CMD_CLAVE")"
else
  echo "    La contraseña ya se mostró al crear. Para verla: $CMD_CLAVE"
fi
echo "    Apagar (pagas solo disco e IP): infra/aws/minimo/apagar.sh   |   Encender: infra/aws/minimo/encender.sh"
