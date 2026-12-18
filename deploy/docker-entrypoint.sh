#!/bin/sh
# Recusa subir com configuração insegura, aplica migrações, garante dados-base/admin e inicia o app.
set -e
fail() { echo "❌ $1" >&2; exit 1; }

[ -n "$DATABASE_URL" ]   || fail "DATABASE_URL não definida"
[ -n "$NEXTAUTH_URL" ]   || fail "NEXTAUTH_URL não definida (ex.: https://marketplace.seudominio.com.br)"
case "$NEXTAUTH_URL" in
  https://*) ;;
  *) [ "$ALLOW_INSECURE_URL" = "true" ] || fail "NEXTAUTH_URL deve começar com https:// (cookies de sessão seguros)" ;;
esac
[ "${#NEXTAUTH_SECRET}" -ge 32 ] || fail "NEXTAUTH_SECRET precisa ter ao menos 32 caracteres (gere com: openssl rand -base64 48)"
case "$NEXTAUTH_SECRET" in
  *dev-secret*|*change-me*|*example*|*secret-key*) fail "NEXTAUTH_SECRET parece um valor de exemplo; gere um novo" ;;
esac

echo "▶ Aplicando migrações do banco..."
tries=0
until node node_modules/prisma/build/index.js migrate deploy; do
  tries=$((tries + 1))
  [ "$tries" -lt 15 ] || fail "banco indisponível ou migração falhou"
  echo "  aguardando o banco ($tries/15)..."; sleep 3
done

echo "▶ Dados-base e administrador..."
node_modules/.bin/tsx prisma/seed-production.ts

echo "▶ Iniciando o app na porta ${PORT:-3000}"
exec node_modules/.bin/next start -p "${PORT:-3000}" -H 0.0.0.0
