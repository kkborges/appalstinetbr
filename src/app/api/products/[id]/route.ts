import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getProviderContext } from "@/lib/api-auth";
import { productUpdateSchema } from "@/lib/product-schema";
import { PlanLimitError, assertCanAddProduct, assertFeatured, assertPhotos, getPlanState } from "@/lib/plans";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        subcategory: true,
        provider: {
          select: {
            id: true,
            tradeName: true,
            legalName: true,
            logo: true,
            phone: true,
            whatsapp: true,
          },
        },
      },
    });

    if (!product) {
      return NextResponse.json(
        { error: "Produto não encontrado" },
        { status: 404 }
      );
    }

    return NextResponse.json({ product });
  } catch (error) {
    console.error("Product fetch error:", error);
    return NextResponse.json(
      { error: "Erro ao buscar produto" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== "PROVIDER") {
      return NextResponse.json(
        { error: "Acesso negado" },
        { status: 403 }
      );
    }

    const { id } = await params;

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

    // Check if product belongs to provider
    const existingProduct = await prisma.product.findFirst({
      where: {
        id,
        providerId: provider.id,
      },
    });

    if (!existingProduct) {
      return NextResponse.json(
        { error: "Produto não encontrado" },
        { status: 404 }
      );
    }

    // Whitelist de campos: impede alterar providerId, slug, id etc. (mass assignment)
    const parsed = productUpdateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
    }

    const { plan } = await getPlanState(provider.id);
    try {
      if (parsed.data.images) assertPhotos(parsed.data.images.length, plan);
      if (parsed.data.isFeatured && !existingProduct.isFeatured) await assertFeatured(provider.id, plan, id);
    } catch (e) {
      if (e instanceof PlanLimitError) return NextResponse.json({ error: e.message, code: "PLAN_LIMIT" }, { status: 409 });
      throw e;
    }

    let product;
    try {
      product = await prisma.product.update({
        where: { id },
        data: parsed.data,
        include: {
          category: true,
          subcategory: true,
        },
      });
    } catch (error) {
      if ((error as { code?: string })?.code === "P2003") {
        return NextResponse.json({ error: "Categoria ou subcategoria inválida" }, { status: 400 });
      }
      throw error;
    }

    return NextResponse.json({ product });
  } catch (error) {
    console.error("Product update error:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar produto" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== "PROVIDER") {
      return NextResponse.json(
        { error: "Acesso negado" },
        { status: 403 }
      );
    }

    const { id } = await params;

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

    // Check if product belongs to provider
    const existingProduct = await prisma.product.findFirst({
      where: {
        id,
        providerId: provider.id,
      },
    });

    if (!existingProduct) {
      return NextResponse.json(
        { error: "Produto não encontrado" },
        { status: 404 }
      );
    }

    // Soft delete - just mark as inactive
    await prisma.product.update({
      where: { id },
      data: { isActive: false },
    });

    return NextResponse.json({ message: "Produto removido com sucesso" });
  } catch (error) {
    console.error("Product deletion error:", error);
    return NextResponse.json(
      { error: "Erro ao remover produto" },
      { status: 500 }
    );
  }
}
