#!/usr/bin/env bash
# Roda DENTRO do contêiner node:22-bookworm (veja deploy/compose.api.yml).
# Constrói o app se o commit mudou desde o último build e então inicia (migrações + seed + next start).
set -euo pipefail
cd "$HOME/app"

SHA="$(git rev-parse HEAD)"
if [ "$(cat .built-sha 2>/dev/null || true)" != "$SHA" ]; then
  echo "▶ Construindo o commit ${SHA:0:7} (primeira vez ou atualização; leva alguns minutos)..."
  # npm ci recria o node_modules do zero e o next build regrava o .next
  npm ci --legacy-peer-deps --no-audit --no-fund
  npm run build
  npm prune --omit=dev --legacy-peer-deps --no-audit --no-fund
  npx prisma generate
  echo "$SHA" > .built-sha
else
  echo "▶ Build do commit ${SHA:0:7} já existe; reaproveitando."
fi

# NODE_ENV=production só agora: durante o npm ci/build precisamos das dependências de desenvolvimento
NODE_ENV=production exec bash deploy/docker-entrypoint.sh
