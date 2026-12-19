import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";

const nul = (v: unknown) => (v === "" || v === undefined ? null : v);
const schema = z
  .object({
    isActive: z.boolean(),
    commissionPercent: z.preprocess(nul, z.number().min(0).max(50, "Comissão máxima: 50%").nullable()),
    activationBounty: z.preprocess(nul, z.number().min(0).max(10000).nullable()),
    pixKey: z.preprocess(nul, z.string().trim().min(3).max(140).nullable()),
    notes: z.preprocess(nul, z.string().trim().max(1000).nullable()),
  })
  .partial();

// Editar vendedor: ativar/desativar, condições próprias de comissão, PIX e observações (somente ADMIN)
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  const profile = await prisma.sellerProfile.findUnique({ where: { userId: id } });
  if (!profile) return NextResponse.json({ error: "Vendedor não encontrado" }, { status: 404 });
  const { isActive, ...rest } = parsed.data;
  await prisma.$transaction([
    prisma.sellerProfile.update({ where: { userId: id }, data: { ...rest, ...(isActive !== undefined && { isActive }) } }),
    ...(isActive !== undefined ? [prisma.user.update({ where: { id }, data: { isActive } })] : []),
  ]);
  return NextResponse.json({ ok: true });
}
