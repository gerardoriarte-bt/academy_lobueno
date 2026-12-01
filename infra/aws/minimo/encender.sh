#!/usr/bin/env bash
# Enciende la instancia de la demo mínima (start) y espera a que la app responda. La IP elástica no cambia,
# así que la URL de CloudFront sigue igual. Los contenedores arrancan solos (restart: unless-stopped).
#
#   infra/aws/minimo/encender.sh [--region us-east-2]
# shellcheck disable=SC2034 # REGION la lee _comun.sh
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=_comun.sh
. "$DIR/_comun.sh"
while [ $# -gt 0 ]; do
  case "$1" in
    --region) REGION="${2:-}"; shift 2 ;;
    -h|--help) sed -n '2,5p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) error "Opción desconocida: $1" ;;
  esac
done
iniciar_aws
ID="$(instancia_id)"
ESTADO="$(estado_instancia "$ID")"
case "$ESTADO" in
  stopped) info "Encendiendo $ID"; aws ec2 start-instances --instance-ids "$ID" >/dev/null ;;
  running|pending) info "La instancia $ID ya está $ESTADO." ;;
  stopping) info "La instancia se está apagando; espero a que termine."; aws ec2 wait instance-stopped --instance-ids "$ID"
            aws ec2 start-instances --instance-ids "$ID" >/dev/null ;;
  *) error "Estado inesperado: $ESTADO" ;;
esac
aws ec2 wait instance-running --instance-ids "$ID"
info "Encendida. Esperando a que la app responda (1 a 3 minutos)..."
esperar_salud "$(salida UrlApp)" || true
echo "    URL: $(salida UrlApp)"
