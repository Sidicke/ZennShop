#!/usr/bin/env bash
# ==============================================================================
# ZennShop — Script de démarrage contrôlé (Production)
# Exécute les migrations Prisma de manière sûre (migrate deploy uniquement),
# vérifie la présence des builds et lance le backend NestJS + frontend Next.js.
# ==============================================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="${ROOT_DIR}/backend"
FRONTEND_DIR="${ROOT_DIR}/frontend"

if [[ ! -f "${BACKEND_DIR}/.env" ]]; then
  echo "[ERREUR] Fichier ${BACKEND_DIR}/.env absent. Copiez backend/.env.example et configurez vos secrets réels." >&2
  exit 1
fi

if [[ ! -f "${BACKEND_DIR}/dist/main.js" ]]; then
  echo "[ERREUR] Build backend introuvable (${BACKEND_DIR}/dist/main.js). Exécutez 'npm run build' dans backend/." >&2
  exit 1
fi

if [[ ! -d "${FRONTEND_DIR}/.next" ]]; then
  echo "[ERREUR] Build frontend introuvable (${FRONTEND_DIR}/.next). Exécutez 'npm run build' dans frontend/." >&2
  exit 1
fi

echo "[1/3] Application des migrations Prisma (migrate deploy)..."
(cd "${BACKEND_DIR}" && npx prisma migrate deploy)

echo "[2/3] Démarrage du backend NestJS (NODE_ENV=production)..."
(cd "${BACKEND_DIR}" && NODE_ENV=production node dist/main.js) &
BACKEND_PID=$!

echo "[3/3] Démarrage du frontend Next.js (NODE_ENV=production)..."
(cd "${FRONTEND_DIR}" && NODE_ENV=production npx next start -p "${FRONTEND_PORT:-3001}") &
FRONTEND_PID=$!

cleanup() {
  echo "Arrêt gracieux de ZennShop..."
  kill "${BACKEND_PID}" "${FRONTEND_PID}" 2>/dev/null || true
  wait "${BACKEND_PID}" "${FRONTEND_PID}" 2>/dev/null || true
}
trap cleanup SIGINT SIGTERM

wait "${BACKEND_PID}" "${FRONTEND_PID}"
