import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole, isUniqueViolation, isNotFound } from "@/lib/api-auth";

const schema = z.object({
  name: z.string().trim().min(2, "Nome deve ter no mínimo 2 caracteres").optional(),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug inválido (use minúsculas, números e hífens)").optional(),
  description: z.string().nullable().optional(),
  order: z.number().int().optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const { id } = await params;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  try {
    const subcategory = await prisma.subcategory.update({ where: { id }, data: parsed.data });
    return NextResponse.json({ subcategory });
  } catch (error) {
    if (isNotFound(error)) return NextResponse.json({ error: "Subcategoria não encontrada" }, { status: 404 });
    if (isUniqueViolation(error)) return NextResponse.json({ error: "Já existe uma subcategoria com esse slug nesta categoria" }, { status: 409 });
    console.error("Subcategory update error:", error);
    return NextResponse.json({ error: "Erro ao atualizar subcategoria" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const { id } = await params;

  const sub = await prisma.subcategory.findUnique({ where: { id }, include: { _count: { select: { products: true } } } });
  if (!sub) return NextResponse.json({ error: "Subcategoria não encontrada" }, { status: 404 });
  if (sub._count.products > 0) {
    return NextResponse.json({ error: `Subcategoria em uso por ${sub._count.products} produto(s).` }, { status: 409 });
  }
  await prisma.subcategory.delete({ where: { id } });
  return NextResponse.json({ message: "Subcategoria removida com sucesso" });
}
