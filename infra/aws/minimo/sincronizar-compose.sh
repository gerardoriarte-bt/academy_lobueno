#!/usr/bin/env bash
# Mantiene idénticos compose.yaml y el compose que la plantilla escribe en la instancia (user-data).
#
#   infra/aws/minimo/sincronizar-compose.sh              # copia compose.yaml dentro de academia-minimo.yaml
#   infra/aws/minimo/sincronizar-compose.sh --verificar  # solo comprueba (sale con 1 si difieren); lo corre desplegar.sh
#
# Se edita SIEMPRE compose.yaml (es el que se prueba en local) y luego se corre este script sin argumentos.
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE="$DIR/compose.yaml"
PLANTILLA="$DIR/academia-minimo.yaml"
SANGRIA="              " # 14 espacios: la sangría del bloque de user-data en la plantilla

incrustado() { # imprime el compose tal como está dentro de la plantilla (sin la sangría)
  awk -v s="$SANGRIA" '
    /<<'"'"'COMPOSE_EOF'"'"'$/ { dentro = 1; next }
    dentro && /^ +COMPOSE_EOF$/ { dentro = 0 }
    dentro { sub("^" s, ""); print }
  ' "$PLANTILLA"
}

if [ "${1:-}" = "--verificar" ]; then
  if diff -u "$COMPOSE" <(incrustado) >/dev/null; then
    echo "OK: compose.yaml coincide con el user-data de academia-minimo.yaml"
    exit 0
  fi
  echo "ERROR: compose.yaml y academia-minimo.yaml difieren. Corre infra/aws/minimo/sincronizar-compose.sh" >&2
  diff -u "$COMPOSE" <(incrustado) | head -20 >&2 || true
  exit 1
fi

TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT
awk -v s="$SANGRIA" -v archivo="$COMPOSE" '
  /<<'"'"'COMPOSE_EOF'"'"'$/ {
    print
    while ((getline linea < archivo) > 0) { print (linea == "" ? "" : s linea) }
    close(archivo)
    dentro = 1
    next
  }
  dentro && /^ +COMPOSE_EOF$/ { dentro = 0 }
  !dentro { print }
' "$PLANTILLA" > "$TMP"
cat "$TMP" > "$PLANTILLA"
echo "Listo: compose.yaml incrustado en academia-minimo.yaml"
