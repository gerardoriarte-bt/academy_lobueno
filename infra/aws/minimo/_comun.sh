#!/usr/bin/env bash
# Funciones comunes de los scripts de la demo mínima. Se usa con `source`; no se ejecuta solo.
# shellcheck shell=bash

STACK="${STACK_MINIMO:-academia-minimo}"
REGION="${AWS_REGION:-${AWS_DEFAULT_REGION:-us-east-2}}"
export AWS_PROFILE="${AWS_PROFILE:-default}"
export AWS_PAGER=""

error() { echo "ERROR: $*" >&2; exit 1; }
info() { echo "==> $*"; }

# Se llama DESPUÉS de leer los argumentos (--region puede cambiar REGION).
iniciar_aws() {
  export AWS_REGION="$REGION" AWS_DEFAULT_REGION="$REGION"
  command -v aws >/dev/null || error "Falta AWS CLI v2."
  # shellcheck disable=SC2034 # la usan los scripts que hacen source de este archivo
  CUENTA="$(aws sts get-caller-identity --query Account --output text 2>/dev/null)" \
    || error "No hay credenciales válidas para el perfil '$AWS_PROFILE'. Configúralo con 'aws configure --profile $AWS_PROFILE' (o 'aws sso login'); no pegues claves en chats."
}

existe_stack() { aws cloudformation describe-stacks --stack-name "$STACK" >/dev/null 2>&1; }
estado_stack() { aws cloudformation describe-stacks --stack-name "$STACK" --query 'Stacks[0].StackStatus' --output text 2>/dev/null || echo ""; }
salida() { aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
parametro() { aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Parameters[?ParameterKey=='$1'].ParameterValue" --output text; }

# Id de la instancia del stack (error claro si no hay stack).
instancia_id() {
  existe_stack || error "No existe el stack $STACK en $REGION (perfil '$AWS_PROFILE')."
  salida InstanciaId
}

estado_instancia() { aws ec2 describe-instances --instance-ids "$1" --query 'Reservations[0].Instances[0].State.Name' --output text; }

# Espera a que https://<cloudfront>/api/salud responda 200 (hasta ~4 minutos).
esperar_salud() {
  local url="$1"
  for _ in $(seq 1 48); do
    if [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$url/api/salud" || true)" = "200" ]; then
      info "La app responde: $url/api/salud -> 200"
      return 0
    fi
    sleep 5
  done
  echo "AVISO: $url/api/salud no respondió 200 a tiempo (los contenedores pueden estar arrancando todavía)." >&2
  return 1
}
