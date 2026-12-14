#!/bin/bash
# Corre EN LA INSTANCIA (/opt/academia/actualizar.sh). desplegar.sh lo copia por SSM en cada actualización
# y lo ejecuta: toma el tag de SSM, baja la imagen, migra, siembra y reinicia.
#
# Modo (línea MODO= del .env, la escribe desplegar.sh --modo):
#   demo        -> datos ficticios (seed-demo) + superadmin.
#   produccion  -> SOLO el superadmin (seed.ts). Lee el cliente de Google de Secrets Manager
#                  (SECRETO_GOOGLE en instancia.conf). Si falta, se detiene ANTES de tocar nada:
#                  lo que está corriendo sigue corriendo.
set -euo pipefail
export HOME=/root
cd /opt/academia
. ./instancia.conf

MODO="$(sed -n 's/^MODO=//p' .env | tail -n 1)"
MODO="${MODO:-demo}"

poner() { # poner CLAVE VALOR: reemplaza o agrega la línea en el .env (sin mostrar el valor)
  local tmp
  tmp="$(mktemp)"
  grep -v "^$1=" .env > "$tmp" || true
  printf '%s=%s\n' "$1" "$2" >> "$tmp"
  cat "$tmp" > .env
  rm -f "$tmp"
}

if [ "$MODO" = "produccion" ]; then
  [ -n "${SECRETO_GOOGLE:-}" ] || { echo "ERROR: falta SECRETO_GOOGLE en instancia.conf (despliega la plantilla nueva)." >&2; exit 1; }
  JSON="$(aws secretsmanager get-secret-value --region "$REGION" --secret-id "$SECRETO_GOOGLE" --query SecretString --output text)"
  ID="$(printf '%s' "$JSON" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("client_id","").strip())')"
  SECRETO="$(printf '%s' "$JSON" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("client_secret","").strip())')"
  if [ -z "$ID" ] || [ -z "$SECRETO" ]; then
    echo "ERROR: el secreto de Google está vacío. Cárgalo con el comando de docs/deploy-aws.md (Producción mínima) y vuelve a desplegar. No se cambió nada." >&2
    exit 1
  fi
  poner AUTH_GOOGLE_ID "$ID"
  poner AUTH_GOOGLE_SECRET "$SECRETO"
  unset JSON ID SECRETO
fi

TAG="$(aws ssm get-parameter --region "$REGION" --name "$PARAM_TAG" --query Parameter.Value --output text)"
REGISTRO="$ACCOUNT.dkr.ecr.$REGION.amazonaws.com"
aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$REGISTRO"
poner IMAGEN_APP "$REGISTRO/$REPO:$TAG"
docker compose pull
docker compose up -d --wait postgres minio
NODE="node --disable-warning=ExperimentalWarning --disable-warning=MODULE_TYPELESS_PACKAGE_JSON"
docker compose run --rm --no-deps app $NODE scripts/migrar.ts
if [ "$MODO" = "demo" ]; then
  docker compose run --rm --no-deps app $NODE scripts/seed-demo.ts
fi
docker compose run --rm --no-deps app $NODE scripts/seed.ts
docker compose up -d --wait --wait-timeout 240 --remove-orphans
docker image prune -f >/dev/null
echo "Modo: $MODO · imagen en marcha: $REGISTRO/$REPO:$TAG"
