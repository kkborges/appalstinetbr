import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";

const schema = z
  .object({
    isVerified: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => v.isVerified !== undefined || v.isActive !== undefined, "Informe isVerified ou isActive");

// Aprovar/revogar verificação e ativar/desativar fornecedor (somente ADMIN)
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const { id } = await params;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  const { isVerified, isActive } = parsed.data;

  const provider = await prisma.provider.findUnique({
    where: { id },
    include: { users: { select: { userId: true } } },
  });
  if (!provider) return NextResponse.json({ error: "Fornecedor não encontrado" }, { status: 404 });

  await prisma.$transaction(async (tx) => {
    if (isVerified !== undefined) {
      await tx.provider.update({
        where: { id },
        data: { isVerified, verificationDate: isVerified ? new Date() : null },
      });
    }
    if (isActive !== undefined) {
      // Desativar o fornecedor bloqueia o login do proprietário e de toda a equipe
      const userIds = [provider.userId, ...provider.users.map((u) => u.userId)];
      await tx.user.updateMany({ where: { id: { in: userIds } }, data: { isActive } });
    }
  });

  const updated = await prisma.provider.findUnique({
    where: { id },
    include: { user: { select: { id: true, name: true, email: true, isActive: true } } },
  });
  return NextResponse.json({ provider: updated });
}
