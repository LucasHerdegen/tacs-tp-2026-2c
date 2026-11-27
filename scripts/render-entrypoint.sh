#!/usr/bin/env bash
set -euo pipefail

export XDG_CONFIG_HOME="${XDG_CONFIG_HOME:-${HOME:-/root}/.config}"
CONFIG_DIR="${XDG_CONFIG_HOME}/tacs"
TOKEN_FILE="${CONFIG_DIR}/token.json"
FALLBACK_TOKEN_FILE="/root/.config/tacs/token.json"
RENDER_SECRET_TOKEN_FILE="/etc/secrets/token.json"
MOUNTED_TOKEN_FILE="/run/secrets/clima-legacy/token.json"
mkdir -p "${CONFIG_DIR}"

LEGACY_READY=false

if [ -n "${LEGACY_CLIMA_TOKEN_JSON:-}" ]; then
  printf '%s\n' "${LEGACY_CLIMA_TOKEN_JSON}" | tr -d '\r' > "${TOKEN_FILE}"
  chmod 600 "${TOKEN_FILE}"
  echo "[render-entrypoint] Sesion de clima-legacy cargada desde LEGACY_CLIMA_TOKEN_JSON en ${TOKEN_FILE}."
  LEGACY_READY=true
elif [ -f "${RENDER_SECRET_TOKEN_FILE}" ] && [ -s "${RENDER_SECRET_TOKEN_FILE}" ]; then
  tr -d '\r' < "${RENDER_SECRET_TOKEN_FILE}" > "${TOKEN_FILE}"
  chmod 600 "${TOKEN_FILE}"
  echo "[render-entrypoint] Sesion de clima-legacy cargada desde Render Secret File (${RENDER_SECRET_TOKEN_FILE}) en ${TOKEN_FILE}."
  LEGACY_READY=true
elif [ -f "${MOUNTED_TOKEN_FILE}" ] && [ -s "${MOUNTED_TOKEN_FILE}" ]; then
  tr -d '\r' < "${MOUNTED_TOKEN_FILE}" > "${TOKEN_FILE}"
  chmod 600 "${TOKEN_FILE}"
  echo "[render-entrypoint] Sesion de clima-legacy cargada desde secreto montado (${MOUNTED_TOKEN_FILE}) en ${TOKEN_FILE}."
  LEGACY_READY=true
elif [ -f "${TOKEN_FILE}" ] && [ -s "${TOKEN_FILE}" ]; then
  echo "[render-entrypoint] Sesion de clima-legacy encontrada en ${TOKEN_FILE}."
  LEGACY_READY=true
elif [ -f "${FALLBACK_TOKEN_FILE}" ] && [ -s "${FALLBACK_TOKEN_FILE}" ]; then
  cp "${FALLBACK_TOKEN_FILE}" "${TOKEN_FILE}"
  chmod 600 "${TOKEN_FILE}"
  echo "[render-entrypoint] Sesion de clima-legacy copiada desde ${FALLBACK_TOKEN_FILE} a ${TOKEN_FILE}."
  LEGACY_READY=true
else
  echo "[render-entrypoint] ADVERTENCIA: No se encontro token.json (/etc/secrets/token.json ni LEGACY_CLIMA_TOKEN_JSON)." >&2
  echo "[render-entrypoint] clima-legacy no se iniciara; el backend arrancara con fallback automatico a WeatherAPI." >&2
fi

SUPERVISOR_PID=""
JAVA_PID=""

cleanup() {
  echo "[render-entrypoint] Recibida senal de apagado; deteniendo backend y clima-legacy..."
  if [ -n "${JAVA_PID}" ]; then
    kill -TERM "${JAVA_PID}" 2>/dev/null || true
  fi
  if [ -n "${SUPERVISOR_PID}" ]; then
    kill -TERM "${SUPERVISOR_PID}" 2>/dev/null || true
  fi
  wait "${JAVA_PID:-}" 2>/dev/null || true
  exit 0
}
trap cleanup TERM INT

if [ "${LEGACY_READY}" = true ]; then
  echo "[render-entrypoint] Iniciando supervisor privado de clima-legacy en 127.0.0.1:9977 (solo loopback)..."
  (
    APP_PID=""
    trap 'kill -TERM "${APP_PID}" 2>/dev/null || true; exit 0' TERM INT
    while true; do
      set +e
      /app/tacs-linux-amd64 &
      APP_PID=$!
      wait "${APP_PID}"
      EXIT_CODE=$?
      set -e
      echo "[clima-legacy] El binario finalizo (exit code=${EXIT_CODE}). Reiniciando automaticamente en 1s..."
      sleep 1
    done
  ) &
  SUPERVISOR_PID=$!
fi

echo "[render-entrypoint] Iniciando Spring Boot en puerto ${PORT:-8080}..."
java -jar /app/app.jar &
JAVA_PID=$!

set +e
wait "${JAVA_PID}"
JAVA_EXIT=$?
set -e

if [ -n "${SUPERVISOR_PID}" ]; then
  kill -TERM "${SUPERVISOR_PID}" 2>/dev/null || true
fi

exit "${JAVA_EXIT}"
