#!/usr/bin/env bash
# Cria o /opt/marketplace/.env.prod com segredos GERADOS AQUI (nada passa por chat/terceiros).
# A senha inicial do administrador é exibida UMA vez, no terminal.
#   bash init-env.sh dono@seudominio.com.br [dominio]
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/marketplace}"
ENV_FILE="$APP_DIR/.env.prod"
EMAIL="${1:-}"
DOMAIN="${2:-marketplace.soservices.com.br}"

die() { echo "❌ $*" >&2; exit 1; }
command -v openssl >/dev/null 2>&1 || die "openssl não encontrado"
command -v ss >/dev/null 2>&1 || die "ss (iproute2) não encontrado: preciso dele para escolher uma porta livre"
[ -n "$EMAIL" ] || die "uso: bash init-env.sh email-do-admin@dominio.com [dominio]"
[[ "$EMAIL" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || die "email inválido: $EMAIL"
[[ "$DOMAIN" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || die "domínio inválido: $DOMAIN"
[ ! -e "$ENV_FILE" ] || die "$ENV_FILE já existe; não vou sobrescrever (apague-o se quiser recomeçar)"

# primeira porta livre a partir de 13100 (este servidor roda outros projetos)
PORT=""
for p in $(seq 13100 13199); do
  if ! ss -ltn "( sport = :$p )" 2>/dev/null | grep -q LISTEN; then PORT="$p"; break; fi
done
[ -n "$PORT" ] || die "nenhuma porta livre entre 13100 e 13199"

ADMIN_PASSWORD="$(openssl rand -hex 12)Aa1"
mkdir -p "$APP_DIR"
umask 077
cat > "$ENV_FILE" <<ENV
POSTGRES_PASSWORD=$(openssl rand -hex 24)
NEXTAUTH_URL=https://$DOMAIN
NEXTAUTH_SECRET=$(openssl rand -base64 48 | tr -d '\n')
APP_PORT=$PORT
PROXY_DOMAIN=$DOMAIN
ADMIN_EMAIL=$EMAIL
ADMIN_PASSWORD=$ADMIN_PASSWORD
ENV
chmod 600 "$ENV_FILE"

cat <<MSG
✅ Criado $ENV_FILE (permissão 600)
   Domínio: https://$DOMAIN   |   porta local do app: $PORT

🔑 Administrador (anote AGORA; esta senha não será mostrada de novo):
   email: $EMAIL
   senha: $ADMIN_PASSWORD
   → entre no site, vá em Configurações › Segurança e troque a senha;
     depois apague a linha ADMIN_PASSWORD de $ENV_FILE.

Próximo passo:  bash deploy-vps.sh
MSG
