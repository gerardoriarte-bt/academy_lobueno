#!/usr/bin/env bash
# Apaga la instancia de la demo mínima (stop). Dejas de pagar la EC2; siguen disco (EBS), IP elástica,
# snapshots y secretos (unos 7 a 8 USD/mes). Los datos y la URL se conservan. Para volver: encender.sh.
#
#   infra/aws/minimo/apagar.sh [--region us-east-2]
# shellcheck disable=SC2034 # REGION la lee _comun.sh
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=_comun.sh
. "$DIR/_comun.sh"
while [ $# -gt 0 ]; do
  case "$1" in
    --region) REGION="${2:-}"; shift 2 ;;
    -h|--help) sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) error "Opción desconocida: $1" ;;
  esac
done
iniciar_aws
ID="$(instancia_id)"
ESTADO="$(estado_instancia "$ID")"
if [ "$ESTADO" = "stopped" ]; then info "La instancia $ID ya está apagada."; exit 0; fi
info "Apagando $ID (estado actual: $ESTADO)"
aws ec2 stop-instances --instance-ids "$ID" >/dev/null
aws ec2 wait instance-stopped --instance-ids "$ID"
info "Apagada. Pagas solo disco, IP elástica, snapshots y secretos. Para volver: infra/aws/minimo/encender.sh"
