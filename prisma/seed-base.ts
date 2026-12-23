import type { PrismaClient } from "@prisma/client";
import { syncTaxonomy, TAXONOMY_VERSION } from "./taxonomy";

/** Dados-base que toda instalação precisa (idempotente: nunca sobrescreve o que o admin editou). */
export const plans = [
  {
    name: "Gratuito",
    slug: "free",
    description: "Plano básico para começar",
    price: 0,
    billingCycle: "MONTHLY" as const,
    features: {
      description: "Ideal para começar",
      features: [
        "Listagem no mapa",
        "1 categoria",
        "3 produtos/serviços",
        "1 foto por produto",
      ],
    },
    maxProducts: 3,
    maxCategories: 1,
    maxPhotosPerProduct: 1,
    maxFeaturedProducts: 0,
    hasEcommerce: false,
    hasCampaigns: false,
    maxCampaignsPerMonth: 0,
    hasAdvancedReports: false,
    isActive: true,
    order: 1,
  },
  {
    name: "Básico",
    slug: "basic",
    description: "Para pequenos negócios",
    price: 79.90,
    billingCycle: "MONTHLY" as const,
    features: {
      description: "Tudo do Gratuito, mais:",
      features: [
        "Pedidos pelo app (até 30/mês)",
        "30 produtos/serviços",
        "5 fotos por produto",
        "Pagamento online (comissão de 6%)",
        "Telefone e WhatsApp visíveis",
      ],
    },
    maxProducts: 30,
    maxCategories: 3,
    maxPhotosPerProduct: 5,
    maxFeaturedProducts: 0,
    hasEcommerce: true
    ,maxOrdersPerMonth: 30, commissionPercent: 6, extraOrderFee: 1.5,
    hasCampaigns: false,
    maxCampaignsPerMonth: 0,
    hasAdvancedReports: false,
    isActive: true,
    order: 2,
  },
  {
    name: "Profissional",
    slug: "professional",
    description: "Para negócios em crescimento",
    price: 179.90,
    billingCycle: "MONTHLY" as const,
    features: {
      description: "Tudo do Básico, mais:",
      features: [
        "Pedidos pelo app (até 200/mês)",
        "150 produtos/serviços",
        "10 fotos por produto",
        "5 produtos em destaque",
        "Campanhas de marketing",
        "Relatórios avançados",
        "Comissão de apenas 4%",
      ],
    },
    maxProducts: 150,
    maxCategories: 5,
    maxPhotosPerProduct: 10,
    maxFeaturedProducts: 5,
    hasEcommerce: true
    ,maxOrdersPerMonth: 200, commissionPercent: 4, extraOrderFee: 1.5,
    hasCampaigns: true,
    maxCampaignsPerMonth: 1,
    hasAdvancedReports: true,
    isActive: true,
    order: 3,
  },
  {
    name: "Premium",
    slug: "premium",
    description: "Recursos ilimitados",
    price: 349.90,
    billingCycle: "MONTHLY" as const,
    features: {
      description: "Tudo do Profissional, mais:",
      features: [
        "Pedidos ilimitados",
        "Produtos e fotos ilimitados",
        "10 produtos em destaque",
        "3 campanhas de marketing/mês",
        "Destaque no mapa",
        "Suporte prioritário",
        "Menor comissão: 2,5%",
      ],
    },
    maxProducts: 0, // 0 = unlimited
    maxCategories: 0,
    maxPhotosPerProduct: 0,
    maxFeaturedProducts: 10,
    hasEcommerce: true
    ,maxOrdersPerMonth: 0, commissionPercent: 2.5, extraOrderFee: 0,
    hasCampaigns: true,
    maxCampaignsPerMonth: 3,
    hasAdvancedReports: true,
    isActive: true,
    order: 4,
  },
];

export async function seedBase(prisma: PrismaClient) {
  const t = await syncTaxonomy(prisma);
  console.log(t.applied ? `✅ Categorias e subcategorias (taxonomia v${TAXONOMY_VERSION}) aplicadas${t.kept.length ? `; mantidas por ainda terem fornecedores: ${t.kept.join(", ")}` : ""}` : "✅ Categorias já na versão atual");
  for (const plan of plans) {
    const created = await prisma.plan.upsert({ where: { slug: plan.slug }, update: {}, create: plan });
    console.log(`✅ Plano: ${created.name}`);
  }
}
