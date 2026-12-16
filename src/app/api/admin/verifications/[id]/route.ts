import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole, isNotFound } from "@/lib/api-auth";

const schema = z.object({
  paid: z.boolean(),
  amount: z.number().positive("Informe um valor maior que zero").max(100000).optional(),
});

// Registrar (ou desfazer) o pagamento de uma vistoria ao fiscal (somente ADMIN)
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const { id } = await params;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  const { paid, amount } = parsed.data;

  const current = await prisma.verification.findUnique({ where: { id }, select: { amount: true } });
  if (!current) return NextResponse.json({ error: "Vistoria não encontrada" }, { status: 404 });
  if (paid && amount === undefined && current.amount == null) {
    return NextResponse.json({ error: "Informe o valor pago" }, { status: 400 });
  }
  try {
    const v = await prisma.verification.update({
      where: { id },
      data: { paidAt: paid ? new Date() : null, ...(amount !== undefined && { amount }) },
      select: { id: true, amount: true, paidAt: true },
    });
    return NextResponse.json({ verification: { ...v, amount: v.amount == null ? null : Number(v.amount) } });
  } catch (error) {
    if (isNotFound(error)) return NextResponse.json({ error: "Vistoria não encontrada" }, { status: 404 });
    throw error;
  }
}
