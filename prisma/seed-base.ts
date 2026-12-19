import type { PrismaClient } from "@prisma/client";

/** Dados-base que toda instalação precisa (idempotente: nunca sobrescreve o que o admin editou). */
export const categories = [
  {
    name: "Alimentação",
    slug: "alimentacao",
    description: "Restaurantes, lanchonetes, padarias e deliveries",
    icon: "🍔",
    order: 1,
    subcategories: [
      { name: "Restaurantes", slug: "restaurantes", order: 1 },
      { name: "Lanchonetes", slug: "lanchonetes", order: 2 },
      { name: "Padarias", slug: "padarias", order: 3 },
      { name: "Cafeterias", slug: "cafeterias", order: 4 },
    ],
  },
  {
    name: "Serviços",
    slug: "servicos",
    description: "Prestadores de serviços diversos",
    icon: "🔧",
    order: 2,
    subcategories: [
      { name: "Manutenção", slug: "manutencao", order: 1 },
      { name: "Limpeza", slug: "limpeza", order: 2 },
      { name: "Beleza", slug: "beleza", order: 3 },
      { name: "Saúde", slug: "saude", order: 4 },
    ],
  },
  {
    name: "Comércio",
    slug: "comercio",
    description: "Lojas e estabelecimentos comerciais",
    icon: "🛒",
    order: 3,
    subcategories: [
      { name: "Supermercados", slug: "supermercados", order: 1 },
      { name: "Farmácias", slug: "farmacias", order: 2 },
      { name: "Pet Shops", slug: "pet-shops", order: 3 },
      { name: "Eletrônicos", slug: "eletronicos", order: 4 },
    ],
  },
  {
    name: "Educação",
    slug: "educacao",
    description: "Escolas, cursos e treinamentos",
    icon: "📚",
    order: 4,
    subcategories: [
      { name: "Escolas", slug: "escolas", order: 1 },
      { name: "Cursos", slug: "cursos", order: 2 },
      { name: "Idiomas", slug: "idiomas", order: 3 },
    ],
  },
  {
    name: "Saúde e Bem-estar",
    slug: "saude-bem-estar",
    description: "Clínicas, academias e espaços de bem-estar",
    icon: "💊",
    order: 5,
    subcategories: [
      { name: "Clínicas", slug: "clinicas", order: 1 },
      { name: "Academias", slug: "academias", order: 2 },
      { name: "Estética", slug: "estetica", order: 3 },
    ],
  },
];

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
  for (const category of categories) {
    const { subcategories, ...categoryData } = category;
    const created = await prisma.category.upsert({ where: { slug: categoryData.slug }, update: {}, create: categoryData });
    console.log(`✅ Categoria: ${created.name}`);
    for (const sub of subcategories ?? []) {
      await prisma.subcategory.upsert({
        where: { categoryId_slug: { categoryId: created.id, slug: sub.slug } },
        update: {},
        create: { ...sub, categoryId: created.id },
      });
    }
  }
  for (const plan of plans) {
    const created = await prisma.plan.upsert({ where: { slug: plan.slug }, update: {}, create: plan });
    console.log(`✅ Plano: ${created.name}`);
  }
}
