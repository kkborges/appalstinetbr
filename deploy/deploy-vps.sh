#!/usr/bin/env bash
# Publica/atualiza o Marketplace no VPS, construindo a imagem no próprio servidor.
# Rode NO VPS (SSH ou terminal do painel), como root ou usuário do grupo docker:
#   curl -fsSLO https://raw.githubusercontent.com/kkborges/appalstinetbr/<branch>/deploy/deploy-vps.sh
#   bash deploy-vps.sh
# Pré-requisito: /opt/marketplace/.env.prod preenchido (modelo: .env.production.example).
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/marketplace}"
REPO_URL="${REPO_URL:-https://github.com/kkborges/appalstinetbr.git}"
BRANCH="${BRANCH:-}"                       # vazio = branch padrão do repositório
PROJECT="${PROJECT:-marketplace}"
ENV_FILE="${ENV_FILE:-$APP_DIR/.env.prod}"

die() { echo "❌ $*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || die "'$1' não encontrado"; }

need docker; need git; need ss   # ss (iproute2) é usado para checar portas; sem ele não dá para garantir que a porta é livre
docker compose version >/dev/null 2>&1 || die "plugin 'docker compose' (v2) não encontrado"
[ -f "$ENV_FILE" ] || die "crie $ENV_FILE antes (modelo: .env.production.example no repositório)"
[ "$(stat -c %a "$ENV_FILE")" = "600" ] || { echo "⚠️  ajustando $ENV_FILE para permissão 600"; chmod 600 "$ENV_FILE"; }

get() { grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2-; }
PORT="$(get APP_PORT)"; PORT="${PORT:-13100}"
PGUSER_="$(get POSTGRES_USER)"; PGUSER_="${PGUSER_:-marketplace}"
PGDB_="$(get POSTGRES_DB)";   PGDB_="${PGDB_:-marketplace}"

mkdir -p "$APP_DIR" "$APP_DIR/backups"
if [ -d "$APP_DIR/repo/.git" ]; then
  echo "▶ Atualizando código..."
  git -C "$APP_DIR/repo" fetch --all --prune
  [ -z "$BRANCH" ] || git -C "$APP_DIR/repo" checkout "$BRANCH"
  git -C "$APP_DIR/repo" pull --ff-only
else
  echo "▶ Baixando código..."
  if [ -n "$BRANCH" ]; then git clone --branch "$BRANCH" "$REPO_URL" "$APP_DIR/repo"; else git clone "$REPO_URL" "$APP_DIR/repo"; fi
fi
cd "$APP_DIR/repo"
echo "   versão: $(git rev-parse --short HEAD) — $(git log -1 --format=%s)"

COMPOSE=(docker compose -p "$PROJECT" -f docker-compose.prod.yml -f deploy/docker-compose.build.yml --env-file "$ENV_FILE")

# Quem escuta nas portas 80/443 deste servidor? (nginx | caddy | traefik | apache | docker | outro | nenhum)
detect_proxy() {
  local l; l="$(ss -ltnpH '( sport = :80 or sport = :443 )' 2>/dev/null || true)"
  [ -n "$l" ] || { echo none; return; }
  case "$l" in
    *nginx*) echo nginx ;; *caddy*) echo caddy ;; *traefik*) echo traefik ;;
    *apache*|*httpd*) echo apache ;; *docker-proxy*) echo docker ;; *) echo other ;;
  esac
}
FOUND_PROXY="$(detect_proxy)"
# PROXY=caddy sobe um Caddy próprio (HTTPS automático) — só se 80/443 estiverem livres
if [ "${PROXY:-}" = "caddy" ]; then
  [ "$FOUND_PROXY" = "none" ] || die "PROXY=caddy exige as portas 80/443 livres, mas já há '$FOUND_PROXY' nelas. Use o proxy existente (veja a orientação no fim)."
  COMPOSE+=(--profile proxy)
fi

# Este servidor roda outros projetos: nunca disputar uma porta que não é nossa
if ss -ltn "( sport = :$PORT )" 2>/dev/null | grep -q LISTEN; then
  if ! docker ps --filter "label=com.docker.compose.project=$PROJECT" --format '{{.Ports}}' | grep -q ":$PORT->"; then
    die "a porta $PORT já está em uso por outro serviço. Defina outra em APP_PORT no $ENV_FILE"
  fi
fi

# Cópia de segurança antes de atualizar (se o banco já existe)
if docker ps --format '{{.Names}}' | grep -qx "$PROJECT-db-1"; then
  out="$APP_DIR/backups/pre-update-$(date +%Y%m%d-%H%M%S).dump"
  echo "▶ Backup antes da atualização: $out"
  docker exec "$PROJECT-db-1" pg_dump -U "$PGUSER_" -Fc "$PGDB_" > "$out" || die "backup falhou; atualização cancelada"
fi

echo "▶ Construindo e subindo (a primeira vez leva alguns minutos)..."
"${COMPOSE[@]}" up -d --build

echo "▶ Aguardando o app ficar saudável..."
for _ in $(seq 1 60); do
  st="$(docker inspect -f '{{.State.Health.Status}}' "$PROJECT-app-1" 2>/dev/null || echo starting)"
  [ "$st" = "healthy" ] && break
  sleep 3
done
if [ "$st" != "healthy" ]; then
  echo "❌ o app não ficou saudável. Últimas linhas do log:"; docker logs --tail 40 "$PROJECT-app-1"; exit 1
fi
DOMAIN="$(get NEXTAUTH_URL | sed -E 's#^https?://##; s#/.*$##')"
echo "✅ App no ar em http://127.0.0.1:$PORT"
"${COMPOSE[@]}" ps
echo
echo "━━ Falta só o HTTPS para https://$DOMAIN ━━"
if [ "${PROXY:-}" = "caddy" ]; then
  echo "Caddy próprio iniciado: ele obtém o certificado (Let's Encrypt) sozinho. Confira o DNS de $DOMAIN → este servidor."
else
  case "$FOUND_PROXY" in
    nginx)
      echo "Proxy detectado: nginx. Crie /etc/nginx/conf.d/$DOMAIN.conf:"
      cat <<NGX
server {
    listen 80;
    server_name $DOMAIN;
    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        client_max_body_size 8m;
    }
}
NGX
      echo "Depois:  nginx -t && systemctl reload nginx && certbot --nginx -d $DOMAIN" ;;
    caddy)
      echo "Proxy detectado: Caddy. Acrescente ao Caddyfile e recarregue:"
      echo "    $DOMAIN { reverse_proxy 127.0.0.1:$PORT }" ;;
    traefik)
      echo "Proxy detectado: Traefik. Este app escuta em 127.0.0.1:$PORT (fora de qualquer rede Docker). Crie um roteador de arquivo (file provider):"
      echo "    http.routers.marketplace: rule=Host(\`$DOMAIN\`) → service url http://host.docker.internal:$PORT (ou o IP do host na bridge)"
      echo "  Como o app só escuta em 127.0.0.1, prefira nginx/Caddy no host ou me diga o seu arranjo." ;;
    apache) echo "Proxy detectado: Apache. Habilite mod_proxy/proxy_http e use ProxyPass / http://127.0.0.1:$PORT/ com RequestHeader set X-Forwarded-Proto https." ;;
    docker) echo "As portas 80/443 são publicadas por um contêiner (provável proxy em Docker). Roteie $DOMAIN para http://<IP do host>:$PORT conforme a documentação dele." ;;
    none)   echo "Nada escuta nas portas 80/443. Para HTTPS automático rode de novo com:  PROXY=caddy bash deploy-vps.sh" ;;
    *)      echo "Algo desconhecido ocupa as portas 80/443 ($(ss -ltnpH '( sport = :80 or sport = :443 )' | head -1 | awk '{print $NF}')). Roteie $DOMAIN para http://127.0.0.1:$PORT nele." ;;
  esac
  echo
  echo "O proxy DEVE entregar o IP real do cliente em X-Forwarded-For (o limite de tentativas depende disso)."
fi
echo "Teste final:  curl -s https://$DOMAIN/api/health"
