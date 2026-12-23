# Reavaliação do projeto — SOServices Marketplace

**Data:** 23/12/2026 (o nome do arquivo foi mantido como combinado)
**Código avaliado:** commit `b1d858b`, branch padrão `claude/location-marketplace-app-01GqWkEf4C18pCCZESiF7qoR`.
Este arquivo está na branch `claude/project-status-review-011h7VajbUxA6xRqfqcDdTxt`, que está 22 commits atrás.

## Atualização após o relatório (23/12/2026)

Commit `28abe62` nesta branch: Next.js 16.5.3 e next-auth 4.24.15, mais correções do `npm audit fix`.
Compilação e o mesmo fluxo via API passaram. Não há mais alertas críticos. Restam 4 entradas altas no `npm audit`,
originadas em `zod` e `nodemailer`, que pedem troca de versão principal.
A branch já inclui o código avaliado (`b1d858b`). **A produção não foi atualizada.**
O CI não está rodando: o GitHub informa que a conta está bloqueada por problema de cobrança.
As seções abaixo descrevem o estado anterior a esta atualização.

## Resumo

O produto está funcional no núcleo (cadastro, busca, pedido, avaliação, painéis, planos, vendedores).
O principal risco são as **dependências com falhas críticas**. Depois vêm a falta de testes automatizados,
a validação das integrações externas e os itens de LGPD.

## Como foi verificado

| Verificação | Resultado |
|---|---|
| `npm ci` | Falha sem `--legacy-peer-deps`; passa com a opção (igual ao CI) |
| `tsc --noEmit` e `npm run build` | Sem erros |
| `npm run lint` | Não funciona (`next lint` não é reconhecido nesta versão do Next) |
| Migrações e seed em PostgreSQL 16 | Aplicados. Sem PostGIS neste ambiente: a linha da extensão foi removida numa cópia descartável |
| Fluxo via API | Cadastro, login dos 3 papéis, pedido, status até "Entregue", avaliação e estatísticas funcionaram |
| Proteção de acesso | `/admin` redireciona sem login; APIs respondem 401/403 |
| `npm audit --omit=dev` | 11 vulnerabilidades: 2 críticas, 7 altas, 2 moderadas |

**Não testado:** Stripe, e-mail (SMTP), push, Cloudinary, login Google/Facebook, telas em navegador,
imagem Docker e o servidor de produção. Os demais itens abaixo vêm da leitura do código e não de auditoria completa.

## 1. O que está pronto

- **Cliente:** busca por localização com mapa, página do fornecedor, carrinho, pedido, acompanhamento e avaliação.
- **Fornecedor:** auto-cadastro, produtos, pedidos, equipe, campanhas (cadastro), configurações, plano e material de divulgação.
- **Admin:** fornecedores, usuários, categorias, planos, vendedores, comissões, integrações, configurações, métricas e fiscalização.
- **Fiscal:** vistoria com GPS e foto, com fila offline.
- **Vendedor parceiro:** link/QR com atribuição, comissões, cartão, folder e panfleto.
- **Planos:** Gratuito, Básico (R$ 79,90), Profissional (R$ 179,90) e Premium (R$ 349,90), com teste, limites e comissão.
- **Pagamentos:** Stripe Checkout, Connect, assinaturas e webhook assinado (código pronto, não testado aqui).
- **Segurança:** guardas por papel, preço do pedido lido do banco, baixa de estoque atômica,
  limite de tentativas em login e cadastro, segredos de integrações criptografados.
- **SEO e PWA:** diretório público por cidade, categoria e bairro, sitemap, manifest e push.
- **Operação:** Dockerfile, Compose com backup diário, migrações, guia de deploy e CI (tipos e build).

## 2. Pendências

### Urgente (antes de expor ou manter em produção)

1. **Atualizar o Next.js** (instalado 16.0.3). Há alertas críticos de execução remota de código e altos de
   contorno de proxy. Usar uma versão acima de todas as faixas apontadas pelo `npm audit` (acima de 16.4.0).
2. **Atualizar o next-auth** (4.24.13) para 4.24.15 ou superior (alerta crítico de validação de e-mail).
3. **Demais alertas:** `npm audit fix`; `zod` e `nodemailer` pedem troca de versão principal.
4. Se o app já está no ar, redeployar após a atualização e conferir se há sinais de acesso indevido.

### Importante

- Nenhum teste automatizado.
- Testar de ponta a ponta Stripe (modo de teste), SMTP, push, Cloudinary e login social.
- Não encontrei páginas de termos de uso e política de privacidade, nem exclusão de conta (LGPD).
- Não encontrei verificação de e-mail no cadastro.
- Backup fica em volume Docker no mesmo servidor: copiar para fora e testar a restauração.
- PIX fora do Stripe é combinado manualmente com o fornecedor, sem confirmação automática.

### Limpeza

- `src/lib/mock-data.ts` (228 linhas) não é usado.
- 3 imagens de teste versionadas em `uploads/`; a pasta não está no `.gitignore`.
- Documentos antigos na raiz (`STATUS.txt`, por exemplo) descrevem versões anteriores.
- Corrigir o script de lint e o conflito que exige `--legacy-peer-deps`.

## 3. Sugestões de melhoria

- Testes primeiro onde há dinheiro: pedidos, estoque, webhook, limites de plano e comissões.
- Incluir `npm audit` e testes no CI; ativar Dependabot ou similar.
- Monitoramento de erros e alerta sobre `/api/health`.
- Limite de requisições compartilhado, apenas se houver mais de uma instância (hoje é em memória).
- Unificar a documentação em `README.md` e `DEPLOY.md`.

## 4. Roadmap

| Fase | Entrega | Pronta quando |
|---|---|---|
| 1. Segurança | Atualizar dependências e redeployar | `npm audit` sem críticas ou altas |
| 2. Confiança | Testes dos fluxos de dinheiro e CI reforçado | CI barra regressões |
| 3. Integrações | Homologar Stripe, e-mail, push e login social | Um pedido pago e uma assinatura em modo de teste |
| 4. Legal e operação | LGPD, verificação de e-mail, backup externo, monitoramento | Restauração de backup testada |
| 5. Piloto | Poucos fornecedores reais em uma cidade | Pedidos reais concluídos e feedback coletado |
| 6. Evolução | Alcance de campanhas, chat, relatórios | Definido pelo retorno do piloto |
