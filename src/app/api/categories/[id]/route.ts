import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole, isUniqueViolation, isNotFound } from "@/lib/api-auth";

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug inválido (use minúsculas, números e hífens)");
const updateSchema = z.object({
  name: z.string().trim().min(2, "Nome deve ter no mínimo 2 caracteres").optional(),
  slug: slug.optional(),
  description: z.string().nullable().optional(),
  icon: z.string().max(8).nullable().optional(),
  order: z.number().int().optional(),
});

// Editar categoria (somente ADMIN)
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const { id } = await params;

  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  try {
    const category = await prisma.category.update({ where: { id }, data: parsed.data });
    return NextResponse.json({ category });
  } catch (error) {
    if (isNotFound(error)) return NextResponse.json({ error: "Categoria não encontrada" }, { status: 404 });
    if (isUniqueViolation(error)) return NextResponse.json({ error: "Já existe uma categoria com esse nome ou slug" }, { status: 409 });
    console.error("Category update error:", error);
    return NextResponse.json({ error: "Erro ao atualizar categoria" }, { status: 500 });
  }
}

// Excluir categoria (somente ADMIN). Bloqueia se estiver em uso.
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const { id } = await params;

  const category = await prisma.category.findUnique({
    where: { id },
    include: { _count: { select: { products: true, providers: true } } },
  });
  if (!category) return NextResponse.json({ error: "Categoria não encontrada" }, { status: 404 });

  if (category._count.products > 0 || category._count.providers > 0) {
    return NextResponse.json(
      {
        error: `Categoria em uso: ${category._count.products} produto(s) e ${category._count.providers} fornecedor(es). Remova ou mova antes de excluir.`,
      },
      { status: 409 }
    );
  }
  await prisma.category.delete({ where: { id } }); // subcategorias vão junto (cascade)
  return NextResponse.json({ message: "Categoria removida com sucesso" });
}
