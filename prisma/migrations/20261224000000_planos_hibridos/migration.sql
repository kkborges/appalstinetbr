-- AlterTable
ALTER TABLE "plans" ADD COLUMN "maxOrdersPerMonth" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "commissionPercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN "extraOrderFee" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN "extraFee" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- Modelo híbrido (mensalidade + comissão decrescente). Ainda sem clientes pagantes: valores novos por slug.
UPDATE "plans" SET "price"=79.90, "maxProducts"=30, "maxFeaturedProducts"=0, "hasEcommerce"=true,
  "maxOrdersPerMonth"=30, "commissionPercent"=6, "extraOrderFee"=1.50, "hasCampaigns"=false, "maxCampaignsPerMonth"=0,
  "features"='{"description":"Tudo do Gratuito, mais:","features":["Pedidos pelo app (até 30/mês)","30 produtos/serviços","5 fotos por produto","Pagamento online (comissão de 6%)","Telefone e WhatsApp visíveis"]}'::jsonb
  WHERE "slug"='basic';
UPDATE "plans" SET "price"=179.90, "maxProducts"=150, "hasEcommerce"=true,
  "maxOrdersPerMonth"=200, "commissionPercent"=4, "extraOrderFee"=1.50,
  "features"='{"description":"Tudo do Básico, mais:","features":["Pedidos pelo app (até 200/mês)","150 produtos/serviços","10 fotos por produto","5 produtos em destaque","Campanhas de marketing","Relatórios avançados","Comissão de apenas 4%"]}'::jsonb
  WHERE "slug"='professional';
UPDATE "plans" SET "price"=349.90, "maxProducts"=0, "hasEcommerce"=true,
  "maxOrdersPerMonth"=0, "commissionPercent"=2.5, "extraOrderFee"=0,
  "features"='{"description":"Tudo do Profissional, mais:","features":["Pedidos ilimitados","Produtos e fotos ilimitados","10 produtos em destaque","3 campanhas de marketing/mês","Destaque no mapa","Suporte prioritário","Menor comissão: 2,5%"]}'::jsonb
  WHERE "slug"='premium';
