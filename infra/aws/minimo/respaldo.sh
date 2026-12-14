#!/bin/bash
# Corre EN LA INSTANCIA cada hora (systemd: academia-respaldo.timer, lo instala desplegar.sh).
# Copia lógica de Postgres (pg_dump, formato custom y comprimido) al bucket privado de respaldos
# (BUCKET_RESPALDOS en instancia.conf). El bucket es versionado y borra lo de más de 35 días.
# Complementa el snapshot diario del disco (DLM): si la máquina se pierde, se pierde como mucho 1 hora.
#
# Restaurar (en una instancia con el compose arriba):
#   aws s3 cp s3://<bucket>/postgres/<archivo>.dump /tmp/r.dump
#   docker compose -f /opt/academia/compose.yaml exec -T postgres pg_restore -U academia -d academia --clean --if-exists < /tmp/r.dump
set -euo pipefail
export HOME=/root
cd /opt/academia
. ./instancia.conf
[ -n "${BUCKET_RESPALDOS:-}" ] || { echo "Sin BUCKET_RESPALDOS en instancia.conf: no hay respaldo." >&2; exit 1; }

FECHA="$(date -u +%Y-%m-%dT%H%MZ)"
DESTINO="s3://$BUCKET_RESPALDOS/postgres/academia-$FECHA.dump"
# Primero a un archivo local: si pg_dump falla, no se sube una copia a medias.
TMP="$(mktemp /var/tmp/academia-respaldo.XXXXXX)"
trap 'rm -f "$TMP"' EXIT
docker compose exec -T postgres pg_dump -U academia -d academia --format=custom --compress=9 > "$TMP"
[ -s "$TMP" ] || { echo "pg_dump no produjo nada: no se sube." >&2; exit 1; }
aws s3 cp "$TMP" "$DESTINO" --region "$REGION" --sse AES256 --only-show-errors
echo "Respaldo listo: $DESTINO ($(du -h "$TMP" | cut -f1))"
