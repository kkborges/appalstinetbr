import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { recordSubscriptionPayment } from "@/lib/commissions";

const schema = z.object({ amount: z.number().positive("Informe o valor").max(100000), note: z.string().trim().max(200).optional() });

// Registra uma mensalidade recebida FORA do Stripe (venda direta) para gerar a comissão do vendedor — somente ADMIN.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  const p = await prisma.provider.findUnique({ where: { id }, select: { sellerId: true } });
  if (!p) return NextResponse.json({ error: "Fornecedor não encontrado" }, { status: 404 });
  if (!p.sellerId) return NextResponse.json({ error: "Este fornecedor não veio de um vendedor parceiro." }, { status: 409 });
  const commission = await recordSubscriptionPayment(id, parsed.data.amount, `manual-${Date.now()}`, parsed.data.note ? `Venda direta: ${parsed.data.note}` : "Venda direta (fora do Stripe)");
  return NextResponse.json({ commission });
}
