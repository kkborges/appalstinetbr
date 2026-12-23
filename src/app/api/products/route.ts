import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getProviderContext } from "@/lib/api-auth";
import { z } from "zod";
import { productSchema } from "@/lib/product-schema";
import { PlanLimitError, assertCanAddProduct, assertFeatured, assertPhotos, getPlanState } from "@/lib/plans";
import { checkActivation } from "@/lib/commissions";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const providerId = searchParams.get("providerId");
    const categoryId = searchParams.get("categoryId");

    const where: any = {
      isActive: true,
      provider: { user: { isActive: true } }, // fornecedor desativado não aparece
    };

    if (providerId) {
      where.providerId = providerId;
    }

    if (categoryId) {
      where.categoryId = categoryId;
    }

    const products = await prisma.product.findMany({
      where,
      include: {
        category: true,
        subcategory: true,
        provider: {
          select: {
            id: true,
            tradeName: true,
            legalName: true,
            logo: true,
          },
        },
      },
      orderBy: [
        { isFeatured: "desc" },
        { createdAt: "desc" },
      ],
    });

    return NextResponse.json({ products });
  } catch (error) {
    console.error("Products fetch error:", error);
    return NextResponse.json(
      { error: "Erro ao buscar produtos" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== "PROVIDER") {
      return NextResponse.json(
        { error: "Acesso negado" },
        { status: 403 }
      );
    }

    // Get provider
    const ctx = await getProviderContext(session.user.id);
    if (ctx?.memberRole === "VIEWER") {
      return NextResponse.json({ error: "Seu perfil é somente leitura" }, { status: 403 });
    }
    const provider = ctx?.provider ?? null;

    if (!provider) {
      return NextResponse.json(
        { error: "Fornecedor não encontrado" },
        { status: 404 }
      );
    }

    const body = await request.json();
    const validatedData = productSchema.parse(body);

    // Limites do plano (produtos, fotos, destaques)
    const { plan } = await getPlanState(provider.id);
    await assertCanAddProduct(provider.id, plan);
    assertPhotos(validatedData.images.length, plan);
    if (validatedData.isFeatured) await assertFeatured(provider.id, plan);

    // Generate slug
    const slug = validatedData.name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

    // Check if slug exists
    const existingProduct = await prisma.product.findFirst({
      where: {
        providerId: provider.id,
        slug,
      },
    });

    const finalSlug = existingProduct
      ? `${slug}-${Date.now()}`
      : slug;

    const product = await prisma.product.create({
      data: {
        ...validatedData,
        slug: finalSlug,
        providerId: provider.id,
        images: validatedData.images,
      },
      include: {
        category: true,
        subcategory: true,
      },
    });

    void checkActivation(provider.id); // bônus do vendedor parceiro, se for o caso

    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    if (error instanceof PlanLimitError) {
      return NextResponse.json({ error: error.message, code: "PLAN_LIMIT" }, { status: 409 });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.errors[0].message },
        { status: 400 }
      );
    }

    if ((error as { code?: string })?.code === "P2003") {
      return NextResponse.json({ error: "Categoria ou subcategoria inválida" }, { status: 400 });
    }

    console.error("Product creation error:", error);
    return NextResponse.json(
      { error: "Erro ao criar produto" },
      { status: 500 }
    );
  }
}
