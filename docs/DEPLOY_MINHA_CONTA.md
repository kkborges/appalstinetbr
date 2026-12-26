<!-- docs/DEPLOY_MINHA_CONTA.md -->
# Minha conta do cliente: o que mudou e como publicar

Branch: `claude/minha-conta-cliente` (base: `ce6c2fb`, a correção de segurança do Next.js).
Nada desta branch está em produção. Publicar = seguir os passos abaixo, com backup antes.

## 1. O que entra

| Módulo | O cliente passa a poder | Arquivos principais |
|---|---|---|
| Correção do login | (interno) a atualização da sessão não aceita mais dados enviados pelo navegador | `src/lib/auth.ts` |
| 1. Meus dados | editar nome, telefone, CPF (uma vez; depois só o suporte) e foto (até 2 MB) | `src/app/api/account/profile`, `src/app/api/account/avatar`, `src/components/account/profile-section.tsx` |
| 2. Endereços | salvar até 10 endereços, marcar um padrão; o carrinho já vem com o padrão e oferece "salvar este endereço" | `prisma/migrations/20261225000000_enderecos_do_cliente`, `src/app/api/account/addresses`, `src/components/account/addresses-section.tsx`, `src/app/marketplace/cart/page.tsx` |
| 3. Segurança e avisos | trocar a senha, ver logins Google/Facebook ligados, criar senha por e-mail (conta só social), ajustar avisos | `src/app/api/account/security`, `src/app/api/auth/forgot-password`, `src/components/account/security-section.tsx`, `notifications-section.tsx` |
| 4. Privacidade | baixar os próprios dados (JSON) e excluir a conta | `src/app/api/account/export`, `src/app/api/account/route.ts`, `src/components/account/privacy-section.tsx` |

Página: `/marketplace/account` (abas `?aba=dados|enderecos|seguranca|avisos|privacidade`), com link "Minha conta" no topo para clientes.
Só contas de cliente (`CLIENT`) acessam; o `src/proxy.ts` protege a rota.

**Excluir conta** não apaga pedidos (o fornecedor e a parte fiscal precisam deles): a conta é desativada e
anonimizada (nome "Conta excluída", e-mail trocado por um endereço inválido, telefone, CPF, foto e senha
removidos), o endereço de entrega e as observações dos pedidos são removidos (ficam só cidade/UF), e endereços,
avisos, logins sociais e aparelhos de push são apagados. Com pedido em andamento, a exclusão é recusada.

## 2. Tecnologias (nenhuma nova)

- Node.js 22, Next.js 16.5.3, next-auth 4.24.15, Prisma 5.22, Zod 3
- PostgreSQL 16 com PostGIS (imagem `postgis/postgis:16-3.4-alpine`)
- Imagens: disco do servidor (`UPLOAD_DIR`) ou Cloudinary, como já era
- Nenhuma dependência nova no `package.json`

## 3. Variáveis de ambiente

Nenhuma variável nova. As que estes módulos usam já existem:

| Variável | Exemplo | Para quê |
|---|---|---|
| `DATABASE_URL` | `postgresql://marketplace:SENHA@db:5432/marketplace?schema=public` | banco (no compose da Hostinger é montada a partir do volume `secrets`) |
| `NEXTAUTH_URL` | `https://marketplace.soservices.com.br` | links de "criar/redefinir senha" no e-mail |
| `NEXTAUTH_SECRET` | (gerado no volume `secrets`) | sessão |
| `UPLOAD_DIR` | `/home/node/uploads` | fotos de perfil quando não há Cloudinary |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, `FACEBOOK_CLIENT_ID` / `FACEBOOK_CLIENT_SECRET` | opcionais | só como reserva; o normal é configurar em Admin › Integrações |

O e-mail de "criar senha" depende do SMTP configurado em Admin › Integrações (o mesmo do "Esqueci minha senha").

## 4. Banco de dados

Uma migração nova, só aditiva: `20261225000000_enderecos_do_cliente` cria a tabela `addresses`.
Ela roda sozinha no start do app (`deploy/docker-entrypoint.sh` executa `prisma migrate deploy`). Não altera
dados existentes.

## 5. Passo a passo (Hostinger, compose `deploy/compose.api.yml`)

1. **Backup** (antes de tudo), como no documento de deploy da correção de segurança: banco, volume de
   segredos e fotos. Banco: `docker exec marketplace-db-1 pg_dump -U marketplace -Fc marketplace > pre-minha-conta.dump`.
2. **Commit:** pegue o SHA completo do último commit da branch (no GitHub ou `git rev-parse claude/minha-conta-cliente`).
3. No painel Docker da Hostinger, projeto `marketplace`: troque `REPO_REF` para esse SHA e recrie o projeto.
4. Acompanhe o log do serviço `app`: ele baixa o commit, roda `npm ci` e `npm run build` (alguns minutos, site
   fora do ar nesse tempo), aplica a migração e inicia. Procure por `20261225000000_enderecos_do_cliente` aplicada.
5. Saúde: `https://marketplace.soservices.com.br/api/health` deve responder `{"status":"ok"}`.

## 6. Conferência depois de publicar (5 minutos, com uma conta de cliente de teste)

- [ ] Topo mostra "Minha conta" com a foto ou as iniciais
- [ ] Meus dados: trocar nome e telefone; o nome novo aparece no topo
- [ ] Enviar e remover uma foto
- [ ] Endereços: salvar dois, trocar o padrão; no carrinho, o padrão já vem escolhido
- [ ] Fazer um pedido com "Outro endereço" e "Salvar este endereço" marcado; ele aparece em Endereços
- [ ] Segurança: trocar a senha e entrar de novo com a nova
- [ ] Privacidade: baixar o arquivo; excluir a conta de teste e ver que o login deixa de funcionar

## 7. Como voltar atrás

Troque `REPO_REF` de volta para o SHA anterior e recrie o projeto. A tabela `addresses` fica no banco sem uso
(não atrapalha a versão antiga). Contas excluídas continuam excluídas; para desfazer isso só restaurando o backup.

## 8. O que ficou para depois

- Cartões salvos no Stripe (módulo 5): depois do teste real de pagamento do roteiro.
- Trocar o e-mail da conta com confirmação.
