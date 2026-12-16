import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole, isUniqueViolation } from "@/lib/api-auth";

const schema = z.object({
  name: z.string().trim().min(2, "Nome deve ter no mínimo 2 caracteres"),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug inválido (use minúsculas, números e hífens)"),
  description: z.string().nullable().optional(),
  order: z.number().int().optional(),
});

// Criar subcategoria dentro de uma categoria (somente ADMIN)
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const { id } = await params;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  const parent = await prisma.category.findUnique({ where: { id }, select: { id: true } });
  if (!parent) return NextResponse.json({ error: "Categoria não encontrada" }, { status: 404 });

  try {
    const subcategory = await prisma.subcategory.create({ data: { ...parsed.data, categoryId: id } });
    return NextResponse.json({ subcategory }, { status: 201 });
  } catch (error) {
    if (isUniqueViolation(error)) return NextResponse.json({ error: "Já existe uma subcategoria com esse slug nesta categoria" }, { status: 409 });
    console.error("Subcategory create error:", error);
    return NextResponse.json({ error: "Erro ao criar subcategoria" }, { status: 500 });
  }
}
