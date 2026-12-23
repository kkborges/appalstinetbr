import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireProvider } from "@/lib/api-auth";
import { phoneSchema, cepSchema, ufSchema, emptyToUndefined } from "@/lib/br";

const schema = z.object({
  role: z.enum(["OPERATOR", "VIEWER"]).optional(),
  isActive: z.boolean().optional(),
  name: z.string().trim().min(3, "Nome deve ter no mínimo 3 caracteres").optional(),
  phone: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), phoneSchema.nullable().optional()),
});

async function findMember(id: string, providerId: string) {
  return prisma.providerUser.findFirst({ where: { id, providerId } });
}

// Editar membro (somente o proprietário). O id é o do vínculo (ProviderUser).
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProvider("owner");
  if (ctx.error) return ctx.error;
  const { id } = await params;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  const member = await findMember(id, ctx.provider.id);
  if (!member) return NextResponse.json({ error: "Membro não encontrado" }, { status: 404 });

  const { role, ...userData } = parsed.data;
  const updated = await prisma.$transaction(async (tx) => {
    if (Object.keys(userData).length) await tx.user.update({ where: { id: member.userId }, data: userData });
    if (role) await tx.providerUser.update({ where: { id }, data: { role } });
    return tx.providerUser.findUnique({
      where: { id },
      include: { user: { select: { id: true, name: true, email: true, phone: true, isActive: true } } },
    });
  });
  return NextResponse.json({ member: updated });
}

// Remover membro (somente o proprietário)
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProvider("owner");
  if (ctx.error) return ctx.error;
  const { id } = await params;

  const member = await findMember(id, ctx.provider.id);
  if (!member) return NextResponse.json({ error: "Membro não encontrado" }, { status: 404 });

  try {
    await prisma.user.delete({ where: { id: member.userId } }); // o vínculo some junto (cascade)
  } catch {
    // Conta com histórico: remove o acesso e desativa em vez de apagar
    await prisma.$transaction([
      prisma.providerUser.delete({ where: { id } }),
      prisma.user.update({ where: { id: member.userId }, data: { isActive: false } }),
    ]);
  }
  return NextResponse.json({ message: "Membro removido com sucesso" });
}
