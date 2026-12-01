#!/usr/bin/env bash
# Borra la demo mínima. ANTES toma un snapshot final del disco (se conserva y sigue costando ~0,05 USD/GB-mes
# hasta que lo borres). Se pierden: la instancia, la IP elástica, CloudFront y los secretos. NO borra el
# repositorio de ECR ni los snapshots diarios que ya tomó Data Lifecycle Manager (quedan hasta que los borres).
#
#   infra/aws/minimo/destruir.sh [--si] [--region us-east-2]
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=_comun.sh
. "$DIR/_comun.sh"
SI=0
while [ $# -gt 0 ]; do
  case "$1" in
    --region) REGION="${2:-}"; shift 2 ;;
    --si) SI=1; shift ;;
    -h|--help) sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) error "Opción desconocida: $1" ;;
  esac
done
iniciar_aws
ID="$(instancia_id)"
VOLUMEN="$(aws ec2 describe-instances --instance-ids "$ID" \
  --query 'Reservations[0].Instances[0].BlockDeviceMappings[0].Ebs.VolumeId' --output text)"

cat <<EOF
Se va a BORRAR el stack $STACK en $REGION (perfil '$AWS_PROFILE'): instancia $ID, IP elástica, CloudFront y secretos.
  - ANTES se toma un snapshot final del disco ($VOLUMEN) y se CONSERVA.
  - Se conservan también el repositorio de ECR y los snapshots diarios que ya existan.
EOF
if [ "$SI" != 1 ]; then
  read -r -p "Escribe el nombre del stack ($STACK) para confirmar: " RESP
  [ "$RESP" = "$STACK" ] || error "Cancelado."
fi

info "Tomando el snapshot final de $VOLUMEN"
SNAP="$(aws ec2 create-snapshot --volume-id "$VOLUMEN" --description "Final de $STACK $(date +%Y-%m-%d)" \
  --tag-specifications "ResourceType=snapshot,Tags=[{Key=Name,Value=$STACK-final},{Key=app,Value=academia},{Key=academia-final,Value=$STACK}]" \
  --query SnapshotId --output text)"
aws ec2 wait snapshot-completed --snapshot-ids "$SNAP"
info "Snapshot final listo: $SNAP"

aws cloudformation delete-stack --stack-name "$STACK"
info "Borrando $STACK (CloudFront tarda unos minutos)..."
aws cloudformation wait stack-delete-complete --stack-name "$STACK"
info "Listo. Snapshot final conservado: $SNAP"
echo "    Para borrarlo cuando ya no lo necesites: aws ec2 delete-snapshot --snapshot-id $SNAP"
echo "    Snapshots diarios que quedan: aws ec2 describe-snapshots --owner-ids self --filters Name=tag:app,Values=academia"
