import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { getPlanState } from "@/lib/plans";
import { notify, providerUserIds } from "@/lib/notify";

const schema = z.object({
  planSlug: z.string().min(1).max(40),
  // dias de teste a partir de hoje (0 = plano ativo sem prazo, ex.: cortesia ou venda direta)
  trialDays: z.number().int().min(0).max(365).default(0),
});

// Atribuir plano manualmente (venda direta, cortesia ou extensão de teste) — somente ADMIN.
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  const plan = await prisma.plan.findUnique({ where: { slug: parsed.data.planSlug } });
  if (!plan) return NextResponse.json({ error: "Plano não encontrado" }, { status: 404 });
  if (!(await prisma.provider.findUnique({ where: { id }, select: { id: true } }))) return NextResponse.json({ error: "Fornecedor não encontrado" }, { status: 404 });
  await getPlanState(id); // garante que a assinatura exista
  const now = new Date();
  const trial = parsed.data.trialDays > 0 && plan.slug !== "free";
  const end = trial ? new Date(now.getTime() + parsed.data.trialDays * 86_400_000) : null;
  await prisma.subscription.update({
    where: { providerId: id },
    data: { planId: plan.id, status: trial ? "TRIAL" : "ACTIVE", startDate: now, endDate: end, nextBillingDate: end ?? new Date(now.getTime() + 30 * 86_400_000), cancelledAt: null },
  });
  void notify(await providerUserIds(id), "system", `Seu plano agora é ${plan.name}`, trial ? `Teste de ${parsed.data.trialDays} dias liberado.` : "Alteração feita pela plataforma.", "/provider/plan");
  return NextResponse.json({ ok: true });
}
