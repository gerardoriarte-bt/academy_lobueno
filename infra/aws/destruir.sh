#!/usr/bin/env bash
# Apaga un entorno de Academy LoBueno en AWS. CONSERVA el bucket de capturas (Retain) y deja un
# snapshot final de RDS (DeletionPolicy: Snapshot). NO borra el repositorio de ECR ni la imagen.
#
#   AWS_PROFILE=default infra/aws/destruir.sh --entorno demo
#   infra/aws/destruir.sh --entorno staging --si
#
# Para prod, RDS tiene DeletionProtection: hay que apagarla antes a mano (decisión consciente).
set -euo pipefail

ENTORNO=""; SI=0
REGION="${AWS_REGION:-${AWS_DEFAULT_REGION:-us-east-2}}"
export AWS_PROFILE="${AWS_PROFILE:-default}"
export AWS_PAGER=""
error() { echo "ERROR: $*" >&2; exit 1; }

while [ $# -gt 0 ]; do
  case "$1" in
    --entorno) ENTORNO="${2:-}"; shift 2 ;;
    --region) REGION="${2:-}"; shift 2 ;;
    --si) SI=1; shift ;;
    -h|--help) sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) error "Opción desconocida: $1" ;;
  esac
done
export AWS_REGION="$REGION" AWS_DEFAULT_REGION="$REGION"
case "$ENTORNO" in staging|prod|demo) ;; *) error "Falta --entorno staging|prod|demo" ;; esac
STACK="academia-$ENTORNO"

command -v aws >/dev/null || error "Falta AWS CLI v2."
aws sts get-caller-identity >/dev/null 2>&1 || error "No hay credenciales válidas para el perfil '$AWS_PROFILE'."
aws cloudformation describe-stacks --stack-name "$STACK" >/dev/null 2>&1 || error "No existe el stack $STACK en $REGION."
BUCKET="$(aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='Bucket'].OutputValue" --output text)"

cat <<EOF
Se va a BORRAR el stack $STACK en $REGION: app, balanceador, CloudFront, RDS, secretos y logs.
  - Se CONSERVA: el bucket de capturas ($BUCKET), un snapshot final de RDS y la imagen en ECR.
  - Se PIERDE: la base en vivo (restáurala desde el snapshot si la necesitas) y los secretos.
EOF
if [ "$SI" != 1 ]; then
  read -r -p "Escribe el nombre del stack ($STACK) para confirmar: " RESP
  [ "$RESP" = "$STACK" ] || error "Cancelado."
fi
aws cloudformation delete-stack --stack-name "$STACK"
echo "==> Borrando $STACK (puede tardar varios minutos)..."
aws cloudformation wait stack-delete-complete --stack-name "$STACK"
echo "==> Listo. Bucket conservado: $BUCKET. Snapshot final: aws rds describe-db-snapshots --snapshot-type manual (o la consola de RDS, Snapshots)."
