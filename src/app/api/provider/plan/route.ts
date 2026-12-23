import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireProvider } from "@/lib/api-auth";
import { getPlanState, monthlyOrderCount, providerResults, effectiveCommission } from "@/lib/plans";
import { getStripeConfig } from "@/lib/stripe";

// Plano atual, uso e planos disponíveis para o fornecedor.
export async function GET() {
  const ctx = await requireProvider("read");
  if (ctx.error) return ctx.error;
  const [state, plans, products, featured, stripe] = await Promise.all([
    getPlanState(ctx.provider.id),
    prisma.plan.findMany({ where: { isActive: true }, orderBy: { order: "asc" } }),
    prisma.product.count({ where: { providerId: ctx.provider.id } }),
    prisma.product.count({ where: { providerId: ctx.provider.id, isFeatured: true } }),
    getStripeConfig(),
  ]);
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const orders = await monthlyOrderCount(ctx.provider.id);
  const results = {
    month: await providerResults(ctx.provider.id, monthStart),
    sinceStart: await providerResults(ctx.provider.id, state.subscription.startDate),
    sinceStartDate: state.subscription.startDate,
  };
  const commissionNow = await effectiveCommission(state, stripe?.feePercent ?? 0);
  const campaigns = await prisma.campaign.count({ where: { providerId: ctx.provider.id, createdAt: { gte: monthStart } } });
  const ser = (p: (typeof plans)[number]) => ({ ...p, price: Number(p.price), commissionPercent: Number(p.commissionPercent), extraOrderFee: Number(p.extraOrderFee) });
  return NextResponse.json(
    {
      current: { plan: ser(state.plan), status: state.status, trialEndsAt: state.trialEndsAt, trialDaysLeft: state.trialDaysLeft, nextBillingDate: state.subscription.nextBillingDate, hasStripeCustomer: !!state.subscription.stripeCustomerId },
      usage: { products, featured, campaigns, orders },
      results,
      commissionNow,
      plans: plans.map(ser),
      canSubscribe: !!stripe,
      isOwner: ctx.memberRole === "OWNER",
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
