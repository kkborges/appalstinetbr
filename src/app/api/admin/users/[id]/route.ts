import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole, isNotFound } from "@/lib/api-auth";
import { phoneSchema, cepSchema, ufSchema, emptyToUndefined } from "@/lib/br";

const schema = z.object({
  isActive: z.boolean().optional(),
  name: z.string().trim().min(3, "Nome deve ter no mínimo 3 caracteres").optional(),
  phone: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), phoneSchema.nullable().optional()),
});

// Ativar/bloquear e editar dados básicos (somente ADMIN)
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const { id } = await params;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  if (id === guard.session.user.id && parsed.data.isActive === false) {
    return NextResponse.json({ error: "Você não pode bloquear a própria conta" }, { status: 400 });
  }
  try {
    const user = await prisma.user.update({
      where: { id },
      data: parsed.data,
      select: { id: true, name: true, email: true, phone: true, role: true, isActive: true },
    });
    return NextResponse.json({ user });
  } catch (error) {
    if (isNotFound(error)) return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    console.error("Admin user update error:", error);
    return NextResponse.json({ error: "Erro ao atualizar usuário" }, { status: 500 });
  }
}
