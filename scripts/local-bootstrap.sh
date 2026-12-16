#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

CHECK_ONLY=0
if [[ "${1:-}" == "--check-only" ]]; then
  CHECK_ONLY=1
elif [[ $# -gt 0 ]]; then
  echo '{"status":"error","code":"UNKNOWN_BOOTSTRAP_FLAG"}'
  exit 1
fi

echo "[1/6] Validando configuracao local (.env.local estritamente loopback, sem exibir segredos)..."
node scripts/lib/bootstrap-env-check.mjs

if [[ "$CHECK_ONLY" -eq 1 ]]; then
  exit 0
fi

echo "[2/6] Verificando Docker e Docker Compose..."
if ! command -v docker >/dev/null 2>&1; then
  echo '{"status":"error","code":"DOCKER_MISSING"}'
  exit 1
fi
docker --version >/dev/null
docker compose version >/dev/null

echo "[3/6] Iniciando PostgreSQL 17 local (compose.dev.yml em 127.0.0.1:5432)..."
docker compose -f compose.dev.yml up -d --wait

echo "[4/6] Gerando cliente Prisma, aplicando migrations e inspecionando schema..."
npm run db:generate
npm run db:migrate:deploy
npm run db:inspect:schema

echo "[5/6] Semeando artigos institucionais e catalogo da agenda (idempotente)..."
npm run db:seed:articles
npm run db:seed:scheduling

echo "[6/6] Conferindo saude de autenticacao, agenda e inventario agregado LGPD..."
npm run auth:check
npm run scheduling:check
npm run privacy:check

cat <<'EOF'

Ambiente local preparado com sucesso (nenhuma conta ou senha padrao foi criada).
Para provisionar a conta unica do titular (Dr. Douglas Vaz com DOCTOR + ADMIN) em terminal interativo:
  npm run auth:provision -- --email titular@local.test --name "Dr. Douglas Vaz" --role DOCTOR --confirm PROVISIONAR
  npm run auth:provision -- --email titular@local.test --add-role ADMIN --confirm PROVISIONAR
  npm run db:seed:scheduling
EOF
