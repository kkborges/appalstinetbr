import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { seedBase } from "./seed-base";

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Este seed cria contas de DEMONSTRAÇÃO com senhas fracas e não pode rodar em produção. Use: npm run seed:prod");
  }
  console.log("Starting database seed...");

  // Create Admin User
  const hashedPassword = await bcrypt.hash("admin123", 12);
  const admin = await prisma.user.upsert({
    where: { email: "admin@marketplace.com" },
    update: {},
    create: {
      email: "admin@marketplace.com",
      password: hashedPassword,
      name: "Administrador",
      role: "ADMIN",
      phone: "(11) 99999-9999",
    },
  });

  console.log("✅ Admin user created:", admin.email);

  // Create Categories

  await seedBase(prisma);

  // Create Demo Provider
  const providerPassword = await bcrypt.hash("provider123", 12);
  const providerUser = await prisma.user.upsert({
    where: { email: "fornecedor@marketplace.com" },
    update: {},
    create: {
      email: "fornecedor@marketplace.com",
      password: providerPassword,
      name: "Fornecedor Demo",
      role: "PROVIDER",
      phone: "(11) 98888-8888",
      document: "12345678901",
      latitude: -23.5505,
      longitude: -46.6333,
    },
  });

  const freePlan = await prisma.plan.findUnique({ where: { slug: "free" } });

  const demoProvider = await prisma.provider.upsert({
    where: { userId: providerUser.id },
    update: {},
    create: {
      userId: providerUser.id,
      legalName: "Demo Fornecedor LTDA",
      tradeName: "Loja Demo",
      document: "12345678000100",
      description: "Esta é uma loja de demonstração do marketplace",
      street: "Avenida Paulista",
      number: "1000",
      neighborhood: "Bela Vista",
      city: "São Paulo",
      state: "SP",
      zipCode: "01310-100",
      country: "BR",
      latitude: -23.5617,
      longitude: -46.6560,
      phone: "(11) 98888-8888",
      whatsapp: "5511988888888",
      isVerified: true,
      verificationDate: new Date(),
    },
  });

  console.log(`✅ Demo provider created: ${demoProvider.tradeName}`);

  // Create subscription for demo provider
  const demoPlan = (await prisma.plan.findUnique({ where: { slug: "professional" } })) ?? freePlan;
  if (freePlan && demoPlan) {
    await prisma.subscription.create({
      data: {
        providerId: demoProvider.id,
        planId: demoPlan.id,
        status: "ACTIVE", // demo: Profissional (recebe pedidos) para os testes manuais
        startDate: new Date(),
        nextBillingDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    console.log(`✅ Subscription created for demo provider`);
  }

  // Link categories to demo provider
  const alimentacaoCategory = await prisma.category.findUnique({
    where: { slug: "alimentacao" },
  });

  if (alimentacaoCategory) {
    await prisma.providerCategory.create({
      data: {
        providerId: demoProvider.id,
        categoryId: alimentacaoCategory.id,
      },
    });

    console.log(`✅ Category linked to demo provider`);
  }

  // Create demo products
  if (alimentacaoCategory) {
    const demoProducts = [
      {
        name: "X-Burger Especial",
        description: "Hambúrguer artesanal 200g, queijo, alface, tomate e molho especial",
        price: 25.90,
        slug: "x-burger-especial",
        images: [
          "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500",
        ],
        isFeatured: true,
        featuredOrder: 1,
      },
      {
        name: "Pizza Margherita",
        description: "Molho de tomate, mussarela, manjericão e azeite",
        price: 45.00,
        slug: "pizza-margherita",
        images: [
          "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=500",
        ],
        isFeatured: true,
        featuredOrder: 2,
      },
      {
        name: "Refrigerante Lata",
        description: "Coca-Cola, Guaraná ou Fanta 350ml",
        price: 5.00,
        slug: "refrigerante-lata",
        images: [
          "https://images.unsplash.com/photo-1554866585-cd94860890b7?w=500",
        ],
        isFeatured: false,
      },
    ];

    for (const product of demoProducts) {
      await prisma.product.create({
        data: {
          ...product,
          providerId: demoProvider.id,
          categoryId: alimentacaoCategory.id,
          isActive: true,
        },
      });

      console.log(`✅ Demo product created: ${product.name}`);
    }
  }

  console.log("\n🎉 Database seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("❌ Error seeding database:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
