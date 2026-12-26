# Deploy em produção (VPS Hostinger)

Este guia leva o projeto do repositório até um endereço `https://` funcionando. Foi escrito a partir de um
ensaio completo feito com a imagem real (banco vazio → migrações → administrador → jornada de compra →
reinício → backup e restauração). O que **não** foi possível testar está listado na seção
[O que ainda não foi verificado](#o-que-ainda-não-foi-verificado).

## Início rápido — `marketplace.soservices.com.br`

O registro DNS **já foi criado** (`marketplace` → `179.198.101.4`; o registro `app` não foi tocado). No VPS, como root:

```bash
mkdir -p /opt/marketplace && cd /opt/marketplace
B=https://raw.githubusercontent.com/kkborges/appalstinetbr/claude/location-marketplace-app-01GqWkEf4C18pCCZESiF7qoR/deploy
curl -fsSLO $B/init-env.sh && curl -fsSLO $B/deploy-vps.sh

bash init-env.sh seu-email@dominio.com.br   # gera os segredos AQUI e mostra a senha do admin uma única vez
bash deploy-vps.sh                          # constrói, sobe e diz qual é o passo de HTTPS para o proxy do servidor
```

Ao final, o script identifica o que ocupa as portas 80/443 (nginx, Caddy, Traefik...) e imprime o trecho exato de
configuração para `marketplace.soservices.com.br`. Se **nada** escutar nelas, rode `PROXY=caddy bash deploy-vps.sh`
para um Caddy próprio com HTTPS automático (Let's Encrypt). Por fim: `curl -s https://marketplace.soservices.com.br/api/health`.

> O "certificado automático da Hostinger" é da hospedagem compartilhada. No VPS o HTTPS vem do proxy instalado no
> próprio servidor (o que já atende `las.` e `api.soservices.com.br`); o app só precisa ficar atrás dele.

## 1. Por que o VPS e não a hospedagem compartilhada

A hospedagem compartilhada da Hostinger só oferece **MySQL**; este projeto usa **PostgreSQL com PostGIS**
(`ILIKE`, JSON, extensão geoespacial). Trocar de banco seria uma reescrita, não um deploy. O **VPS** (Ubuntu +
Docker) roda PostgreSQL normalmente e isola o projeto dos demais sites da conta.

> ⚠️ O VPS `srv2041964` **já roda outros projetos** (`las-v5-*`, `voz_em_jogo_*`, um registry...). Por isso o
> deploy é discreto: projeto Docker próprio (`marketplace`), banco próprio, rede própria, app publicado **apenas
> em `127.0.0.1`** numa porta livre, limites de memória. O script recusa subir se a porta estiver ocupada por
> outro serviço.

```
Internet ──► [seu proxy HTTPS no VPS: nginx/Caddy]  ──► 127.0.0.1:13100 ──► app (Next.js)
                                                                              │
                                                       rede interna do projeto ▼
                                                         db (PostgreSQL+PostGIS)   backup (pg_dump diário)
```

## 2. Antes de começar (decisões suas)

| Item | O que decidir |
|---|---|
| **Domínio** | Ex.: `marketplace.seudominio.com.br`. Registro **A** → IP do VPS (`179.198.101.4`). *Para `marketplace.soservices.com.br` já está criado.* |
| **Proxy HTTPS** | Descubra o que já atende as portas 80/443 no VPS (`ss -ltnp \| grep -E ':80\|:443'`). Use o mesmo (veja §5). **Não suba outro na 80/443.** |
| **Imagens** | Precisa de conta no [Cloudinary](https://cloudinary.com) (plano gratuito serve). Sem ele o app funciona, mas o envio de fotos responde "não configurado". |
| **Mapa** | O mapa usa os tiles públicos do OpenStreetMap, cuja [política](https://operations.osmfoundation.org/policies/tiles/) **não permite uso comercial/intenso**. Para produção real, contrate um provedor de tiles (MapTiler, Stadia, Mapbox) e troque a URL em `src/components/maps/map-client.tsx`. |

## 3. Preparar o servidor

No VPS (SSH, ou o terminal do painel da Hostinger):

```bash
mkdir -p /opt/marketplace && cd /opt/marketplace

# 1) segredos (gere na hora; não reaproveite os de teste)
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"
echo "NEXTAUTH_SECRET=$(openssl rand -base64 48 | tr -d '\n')"
echo "ADMIN_PASSWORD=$(openssl rand -base64 18 | tr -d '/+=\n')Aa1"

# 2) crie o arquivo de ambiente a partir do modelo do repositório
nano /opt/marketplace/.env.prod      # conteúdo: .env.production.example
chmod 600 /opt/marketplace/.env.prod
```

Campos obrigatórios: `POSTGRES_PASSWORD`, `NEXTAUTH_URL` (com `https://`), `NEXTAUTH_SECRET`,
`ADMIN_EMAIL`, `ADMIN_PASSWORD` (mín. 12 caracteres). O app **se recusa a subir** com segredo curto/de exemplo ou
URL sem HTTPS, e o compose recusa subir sem senha de banco.

## 4. Subir

### Caminho A — construir no próprio VPS (mais simples, sem registro)

```bash
curl -fsSLo deploy-vps.sh https://raw.githubusercontent.com/kkborges/appalstinetbr/<BRANCH>/deploy/deploy-vps.sh
bash deploy-vps.sh          # BRANCH=nome REPO_URL=... APP_DIR=... para personalizar
```

O script: baixa/atualiza o código → checa se a porta é sua → **faz backup do banco antes de atualizar** →
constrói a imagem → sobe → espera ficar saudável. A primeira construção leva alguns minutos (imagem ~2,5 GB).
Repositório privado? Use `REPO_URL=https://<TOKEN>@github.com/kkborges/appalstinetbr.git` (token só de leitura).

### Caminho B — imagem pronta no GHCR

1. No GitHub: *Actions → Build image → Run workflow* (ou crie uma tag `v1.0.0`). Publica
   `ghcr.io/kkborges/appalstinetbr:latest`.
2. Torne o pacote **público** (ou faça `docker login ghcr.io` no VPS).
3. Suba só com o compose (sem `build`), que é o que a API/painel Docker da Hostinger aceita:
   `docker compose -p marketplace -f docker-compose.prod.yml --env-file .env.prod up -d`

## 5. HTTPS (proxy reverso)

O app escuta só em `127.0.0.1:13100`. Aponte seu proxy para ele. **O proxy precisa acrescentar o IP real do
cliente em `X-Forwarded-For`** — o limite de tentativas de login/cadastro usa a *última* entrada desse cabeçalho.

nginx (já existente no host):

```nginx
server {
    server_name marketplace.seudominio.com.br;
    listen 80;
    location / {
        proxy_pass         http://127.0.0.1:13100;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        client_max_body_size 8m;
    }
}
# depois:  certbot --nginx -d marketplace.seudominio.com.br
```

Caddy: `marketplace.seudominio.com.br { reverse_proxy 127.0.0.1:13100 }` (HTTPS automático).

## 6. Verificação pós-deploy

```bash
curl -s https://marketplace.seudominio.com.br/api/health          # {"status":"ok"}
curl -sI https://marketplace.seudominio.com.br | grep -i -E 'x-frame|x-content|permissions'
docker compose -p marketplace ps                                   # app (healthy), db (healthy), backup (Up)
```

No navegador: entre com `ADMIN_EMAIL`/`ADMIN_PASSWORD` → **Configurações → Segurança → troque a senha** →
remova `ADMIN_PASSWORD` do `.env.prod` e rode o script de novo (o admin já existe, nada é sobrescrito).
Em **Configurações** ajuste nome do site, contato e raio de busca. Crie contas FISCAL em **Usuários**.

## 7. Operação

| Tarefa | Comando |
|---|---|
| Logs do app | `docker logs -f marketplace-app-1` |
| Atualizar | `bash /opt/marketplace/deploy-vps.sh` (faz backup antes) |
| Reiniciar | `docker compose -p marketplace restart app` |
| Parar sem perder dados | `docker compose -p marketplace down` (**nunca** `-v`: apaga o banco) |
| Backup manual | `docker exec marketplace-db-1 pg_dump -U marketplace -Fc marketplace > backup.dump` |
| Backups automáticos | volume `marketplace_backups`, 1 por dia, 14 dias (ver abaixo) |
| Redefinir senha do admin | `ADMIN_RESET_PASSWORD=true` + novo `ADMIN_PASSWORD` no `.env.prod`, rodar o script, **remover os dois** |

**Backups:** ficam no mesmo servidor. Copie-os para fora (outro servidor/armazenamento):
`docker cp marketplace-backup-1:/backups ./backups-$(date +%F)`. Restaurar (testado):

```bash
docker exec marketplace-backup-1 sh -c 'createdb -h db restore_check && pg_restore -h db -d restore_check --no-owner /backups/<arquivo>.dump'
# para restaurar sobre o banco real: pare o app, recrie o banco e rode pg_restore -d marketplace --clean --if-exists
```

**Reverter uma atualização:** o script atualiza só "para frente" (`pull --ff-only`), então para voltar rode o
compose direto a partir de um commit anterior:

```bash
cd /opt/marketplace/repo && git checkout <commit-anterior>
docker compose -p marketplace -f docker-compose.prod.yml -f deploy/docker-compose.build.yml --env-file ../.env.prod up -d --build
# se a migração tiver alterado dados, restaure o backup feito antes: /opt/marketplace/backups/pre-update-*.dump
# para voltar ao normal depois: git checkout <branch> && bash /opt/marketplace/deploy-vps.sh
```

## 8. Segurança (checklist)

- [x] Banco **não** publicado (só na rede interna); app só em `127.0.0.1`.
- [x] Recusa de segredo fraco / URL sem HTTPS / banco sem senha.
- [x] Sem contas de demonstração: o seed de desenvolvimento **recusa rodar** com `NODE_ENV=production`.
- [x] Limite de tentativas: login (8/15 min por IP+email, 40/15 min por IP), cadastros (10/h por IP), pedidos, troca de senha.
- [x] Cabeçalhos: `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`; sem `X-Powered-By`.
- [ ] **Firewall do VPS**: deixe abertas só 22 (idealmente restrita), 80 e 443 (painel Hostinger → VPS → Firewall).
- [ ] **Chave SSH** em vez de senha de root; desative login por senha.
- [ ] Copiar os backups para fora do servidor.
- O limite de tentativas é **em memória**: vale para uma instância (o caso deste deploy). Com várias instâncias
  seria preciso Redis.

## 9. O que ainda não foi verificado

Não existia como testar aqui, por isso **valide no seu servidor**:

- O **deploy no VPS real** (o script foi validado em sintaxe e a imagem/compose foram exercitados num Docker
  local equivalente, mas nada foi executado no servidor da Hostinger).
- O **proxy HTTPS e o certificado** do seu domínio e o repasse de `X-Forwarded-For`.
- O **workflow do GitHub Actions** e o push para o GHCR.
- O **upload de imagens** com Cloudinary real e o **mapa** com seu provedor de tiles.
- **Pagamento online** e **e-mail** não existem (pagamento é combinado na entrega; sem recuperação de senha por e-mail).

## 10. Problemas que já encontramos (e como o projeto evita)

| Sintoma | Causa | Solução aplicada |
|---|---|---|
| `Prisma failed to detect the libssl/openssl version` e migração em loop | imagem Alpine sem o pacote `openssl` | base `node:22-bookworm` (traz OpenSSL) |
| `Installing TypeScript as it was not found while loading "next.config.ts"` e erro `preview-props.json` | config em `.ts` exige `typescript` (removido da imagem de produção) | `next.config.mjs` |
| Banco com `CREATE EXTENSION postgis` falhando | imagem `postgres` comum não tem PostGIS | `postgis/postgis:16-3.4-alpine` |
| Aplicar o schema em produção | `db push` não versiona | migrações em `prisma/migrations` (`prisma migrate deploy` no start) |

Banco de desenvolvimento já existente (criado com `db push`)? Marque a migração inicial como aplicada em vez
de reaplicar: `npx prisma migrate resolve --applied 20261218000000_init`.

## Uploads de imagem, avisos e app no celular

- **Imagens:** sem Cloudinary configurado, as imagens (produtos e foto da vistoria) são gravadas em `UPLOAD_DIR` (no compose da API: `/home/node/uploads`, dentro do volume `appdata`) e servidas por `/api/uploads/<arquivo>`. Aceita JPG/PNG/WEBP/GIF até 5 MB; SVG é recusado. **Inclua esse volume nos seus backups** (o backup automático cobre só o banco). Com `CLOUDINARY_CLOUD_NAME` definido, o envio vai para o Cloudinary.
- **Avisos:** ficam dentro do app (sino). Não dependem de e-mail. Recuperação de senha e avisos por e-mail exigem um servidor SMTP, ainda não integrado.
- **Celular:** o site é um PWA instalável (Android: "Instalar app" no Chrome; iPhone: Compartilhar › Adicionar à Tela de Início).

## Integrações (Admin › Integrações)

SMTP (e-mail), gateway de pagamento e Cloudinary são cadastrados pela tela **Admin › Integrações**. Senhas e chaves ficam **criptografadas no banco** (AES-256-GCM, chave derivada do `NEXTAUTH_SECRET`) e nunca voltam para o navegador. **Se você trocar o `NEXTAUTH_SECRET`, digite as chaves de novo.** Variáveis `SMTP_HOST/PORT/USER/PASSWORD/FROM` e `CLOUDINARY_*` continuam valendo como reserva. Com SMTP configurado, funcionam "Esqueci minha senha" e os avisos por e-mail. O pagamento online usa o **Stripe Checkout**: depois de salvar a chave secreta e o segredo do webhook (`whsec_…`) em Admin › Integrações, cada fornecedor ativa "Pagamento online" em Configurações. O webhook é `https://SEU-DOMINIO/api/webhooks/stripe` (eventos `checkout.session.completed`, `…async_payment_succeeded`, `…async_payment_failed`, `…expired`). Usa **Stripe Connect (contas Express)**: ative o Connect na sua conta Stripe; cada fornecedor conecta a própria conta em Configurações › Receber pagamentos online. O pagamento vai direto para a conta do fornecedor (destination charge) e a plataforma retém a comissão definida em Admin › Integrações (campo "Comissão da plataforma"). Cancelar um pedido pago online estorna o cliente, reverte a transferência e devolve a comissão.

## App no celular (PWA), modo offline, push e login social

- **Instalação:** o site é um PWA. Um aviso convida a instalar (Android/Chrome); no iPhone: Safari › Compartilhar › Adicionar à Tela de Início (necessário também para receber push).
- **Offline:** páginas já visitadas abrem sem internet. O **fiscal** pode registrar vistorias sem conexão: foto, GPS e horário ficam guardados no aparelho (IndexedDB) e são enviados sozinhos quando a internet volta. Ao sair da conta, dados em cache do usuário são apagados; vistorias ainda não enviadas ficam guardadas.
- **Push:** Web Push com chaves VAPID geradas automaticamente na primeira vez (a privada fica criptografada no banco). Cada usuário ativa em "sino › engrenagem › Ativar neste aparelho". Exige HTTPS.
- **Login social (Google/Facebook):** configurar em Admin › Integrações. Só CLIENT e FISCAL entram por rede social; ADMIN e FORNECEDOR continuam com e-mail e senha. **Instagram não é suportado:** a Meta encerrou a API de login do Instagram para apps de consumidores.

## Planos, período de teste e assinatura

- **Teste:** todo fornecedor novo ganha N dias (padrão 60) com os recursos de um plano (padrão Profissional), sem cartão. No fim a conta volta sozinha ao **Gratuito**. Configure em Admin › Configurações › "Período de teste". Fornecedores já cadastrados sem assinatura ganham o teste no primeiro acesso.
- **Limites** (Admin › Planos): produtos, fotos por produto, destaques, campanhas por mês e **receber pedidos pelo app** são aplicados de verdade. Fornecedor sem "pedidos pelo app" aparece no mapa com telefone/WhatsApp, mas o cliente não consegue pedir.
- **Rotina:** o servidor encerra testes vencidos e avisa 7 e 1 dia antes (a cada 6 horas, dentro do próprio app; com várias instâncias, cada uma roda e a operação é idempotente).
- **Cobrança da assinatura (Stripe):** o fornecedor assina em Meu plano; o dinheiro vai para a **conta Stripe da plataforma**. Usa o mesmo webhook dos pedidos; adicione os eventos `customer.subscription.updated`, `customer.subscription.deleted` e `invoice.payment_failed`. Para trocar de plano, o fornecedor cancela em "Gerenciar assinatura" e assina o novo. Sem Stripe, o admin atribui planos manualmente em Admin › Fornecedores › Detalhes.

## Vendedores parceiros e comissões

- **Cadastro:** Admin › Vendedores › Novo vendedor (e-mail e senha inicial). Cada vendedor ganha um código (ex.: `MARIAS-K7Q2`), um link `https://SEU-DOMINIO/r/CODIGO` e um QR code no painel dele (`/seller/dashboard`).
- **Atribuição:** quem se cadastra como fornecedor pelo link/QR (cookie de 30 dias) fica ligado ao vendedor. O admin pode trocar o vendedor de um fornecedor em Admin › Fornecedores › Detalhes.
- **Comissões** (padrões em Admin › Configurações › "Vendedores parceiros"; cada vendedor pode ter condições próprias): bônus único quando o fornecedor ativa (padrão: 3 produtos) e percentual das mensalidades pagas nos primeiros N meses. Nascem **em análise**; o admin aprova, paga por fora (PIX) e marca como paga. Planilha CSV em Admin › Vendedores › Comissões.
- **Mensalidades pelo Stripe** geram comissão via evento `invoice.paid` (adicione ao webhook). Vendas diretas (fora do Stripe) geram comissão pelo botão "Gerar comissão" no detalhe do fornecedor.
- O vendedor só vê os próprios fornecedores (nome, bairro, telefone, plano, produtos), nunca e-mail ou CPF/CNPJ.

## Captação e divulgação (SEO, página de apresentação, QR e panfletos)

- **Página para fornecedores:** `/para-fornecedores` (usa cidade/bairro do lançamento, dias de teste e planos reais). O link/QR do vendedor (`/r/CODIGO`) leva a ela, já com o código.
- **Diretório público:** `/negocios`, `/negocios/<cidade>`, `/negocios/<cidade>/<categoria>`, `/negocios/<cidade>/bairro/<bairro>` (renderizado no servidor, com título, descrição e canonical). Cada página de fornecedor tem dados estruturados (schema.org) e Open Graph.
- **Google:** `/sitemap.xml` e `/robots.txt` são gerados sozinhos. Depois do deploy, cadastre o domínio no Google Search Console (propriedade de prefixo de URL) e envie o sitemap.
- **Impressos:** fornecedor: Divulgar › cartaz com QR (A4); vendedor: Panfleto para imprimir (A5, com o QR do vendedor). Use "Salvar em PDF" para levar à gráfica.
- As configurações públicas (`/api/settings/public`) não incluem condições comerciais (comissões, plano do teste).

## Identidade visual
Logomarca "SOServices Marketplace" em `public/brand/` (SVG/PNG, ícones PWA, favicon, OG image). Componente: `src/components/brand/logo.tsx`. Cores: azul-marinho `#222B3D`, rosa `#EB1950`. O kit completo (impressão, redes sociais) é entregue à parte.

## Planos híbridos (mensalidade + comissão)
Cada plano tem `maxOrdersPerMonth` (0 = ilimitado), `commissionPercent` (retida de pagamento online; 0 = usa a comissão global das Integrações) e `extraOrderFee` (R$ por pedido acima do limite, cobrado só em pagamento online; 0 = bloqueia novos pedidos). Valores iniciais: Básico R$ 79,90 (30 pedidos, 6%), Profissional R$ 179,90 (200, 4%), Premium R$ 349,90 (ilimitado, 2,5%). A migração `20261224000000_planos_hibridos` já aplica esses valores; depois edite em Admin › Planos. Avisos ao fornecedor a 80% e 100% do limite.

## Categorias e subcategorias
Definidas em `prisma/taxonomy.ts` (16 categorias, 122 subcategorias), com base na estrutura da CNAE 2.3 (IBGE/CONCLA) reagrupada pela forma como o consumidor procura. Cada subcategoria existe em uma única categoria; um negócio que atua em mais de uma área escolhe mais de uma categoria no cadastro (até 5). A sincronização roda uma vez por versão (`TAXONOMY_VERSION`, gravada em `system_settings`) na subida do app, move produtos e fornecedores dos itens antigos para os equivalentes e não toca em categorias criadas à mão pelo admin. Para mudar a lista no futuro, edite o arquivo e aumente `TAXONOMY_VERSION`.

## Teste grátis: comissão e balanço
Durante o teste não há mensalidade. A comissão sobre pagamento online é 0% nos primeiros `trialCommissionFreeDays` (padrão 30) e `trialCommissionPercent` (padrão 2,5%) depois, até o fim do teste (Admin › Configurações › Teste). Nos dias 30 e 50 o fornecedor recebe um aviso com pedidos e valor vendidos; “Meu plano” mostra os resultados e quanto cada plano custaria para o movimento do mês.

## Impressão (cartaz, panfleto, cartão, folder)
As páginas de impressão usam `PrintRoot` (`src/components/print-sheet.tsx`) + regras em `globals.css`: só a peça aparece, sem margens do navegador, tamanho de papel definido (cartaz A4, panfleto A5 ou 2 por A4 paisagem, cartão A4 com 10, folder A4 paisagem frente e verso) e cores de fundo ligadas. A logo vai em vetor completo (`public/brand/hq`). Na janela de impressão: margens “nenhuma” e escala 100%.

## Minha conta do cliente

Dados pessoais, endereços salvos, segurança, avisos e privacidade (baixar dados e excluir conta) em
`/marketplace/account`. O que mudou, a migração nova e o passo a passo de publicação estão em
[docs/DEPLOY_MINHA_CONTA.md](docs/DEPLOY_MINHA_CONTA.md).
