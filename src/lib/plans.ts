import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { notify, providerUserIds } from "@/lib/notify";
import type { Plan, Subscription } from "@prisma/client";

const DAY = 86_400_000;
const FREE_SLUG = "free";

export type EffectiveStatus = "TRIAL" | "ACTIVE" | "SUSPENDED" | "FREE";

export interface PlanState {
  subscription: Subscription;
  plan: Plan;
  status: EffectiveStatus;
  trialEndsAt: Date | null;
  trialDaysLeft: number | null;
}

async function planBySlug(slug: string): Promise<Plan | null> {
  return prisma.plan.findUnique({ where: { slug } });
}

/** Cria a assinatura inicial do fornecedor: teste (se configurado) ou plano Gratuito. */
export async function startInitialSubscription(providerId: string): Promise<Subscription> {
  const settings = await getSettings();
  const free = await planBySlug(FREE_SLUG);
  if (!free) throw new Error("Plano Gratuito não encontrado (rode o seed)");
  const now = new Date();
  if (settings.trialDays > 0) {
    const trialPlan = (await planBySlug(settings.trialPlanSlug)) ?? free;
    if (trialPlan.slug !== FREE_SLUG) {
      const end = new Date(now.getTime() + settings.trialDays * DAY);
      return prisma.subscription.create({
        data: { providerId, planId: trialPlan.id, status: "TRIAL", startDate: now, endDate: end, nextBillingDate: end },
      });
    }
  }
  return prisma.subscription.create({
    data: { providerId, planId: free.id, status: "ACTIVE", startDate: now, nextBillingDate: new Date(now.getTime() + 30 * DAY) },
  });
}

/** Passa para o Gratuito (fim do teste ou assinatura cancelada). Idempotente. */
export async function downgradeToFree(providerId: string, why: "trial_ended" | "cancelled"): Promise<void> {
  const free = await planBySlug(FREE_SLUG);
  if (!free) return;
  const r = await prisma.subscription.updateMany({
    where: { providerId, NOT: { planId: free.id, status: "ACTIVE" } },
    data: { planId: free.id, status: "ACTIVE", endDate: null, subscriptionId: null },
  });
  if (r.count === 0) return;
  void notify(
    await providerUserIds(providerId),
    "system",
    why === "trial_ended" ? "Seu período de teste terminou" : "Sua assinatura foi encerrada",
    "Sua conta continua ativa no plano Gratuito. Para recuperar os recursos completos, escolha um plano em “Meu plano”.",
    "/provider/plan"
  );
}

/** Estado do plano do fornecedor. Cria a assinatura se faltar e já aplica o fim do teste. */
export async function getPlanState(providerId: string): Promise<PlanState> {
  let sub = await prisma.subscription.findUnique({ where: { providerId } });
  if (!sub) sub = await startInitialSubscription(providerId);
  if (sub.status === "TRIAL" && sub.endDate && sub.endDate.getTime() <= Date.now()) {
    await downgradeToFree(providerId, "trial_ended");
    sub = (await prisma.subscription.findUnique({ where: { providerId } }))!;
  }
  const plan = (await prisma.plan.findUnique({ where: { id: sub.planId } }))!;
  const isFree = plan.slug === FREE_SLUG;
  const trialEndsAt = sub.status === "TRIAL" ? sub.endDate : null;
  return {
    subscription: sub,
    plan,
    status: sub.status === "TRIAL" ? "TRIAL" : sub.status === "SUSPENDED" ? "SUSPENDED" : isFree ? "FREE" : "ACTIVE",
    trialEndsAt,
    trialDaysLeft: trialEndsAt ? Math.max(0, Math.ceil((trialEndsAt.getTime() - Date.now()) / DAY)) : null,
  };
}

// ---------- limites do plano (0 = ilimitado) ----------
export class PlanLimitError extends Error {
  status = 409;
}
const upgrade = " Veja os planos em “Meu plano”.";

export async function assertCanAddProduct(providerId: string, plan: Plan) {
  if (plan.maxProducts > 0) {
    const n = await prisma.product.count({ where: { providerId } });
    if (n >= plan.maxProducts) throw new PlanLimitError(`O plano ${plan.name} permite até ${plan.maxProducts} produto(s)/serviço(s).${upgrade}`);
  }
}
export function assertPhotos(count: number, plan: Plan) {
  if (plan.maxPhotosPerProduct > 0 && count > plan.maxPhotosPerProduct)
    throw new PlanLimitError(`O plano ${plan.name} permite até ${plan.maxPhotosPerProduct} foto(s) por produto.${upgrade}`);
}
export async function assertFeatured(providerId: string, plan: Plan, excludeProductId?: string) {
  const n = await prisma.product.count({ where: { providerId, isFeatured: true, ...(excludeProductId && { NOT: { id: excludeProductId } }) } });
  if (n >= plan.maxFeaturedProducts)
    throw new PlanLimitError(plan.maxFeaturedProducts === 0 ? `O plano ${plan.name} não inclui produtos em destaque.${upgrade}` : `O plano ${plan.name} permite até ${plan.maxFeaturedProducts} produto(s) em destaque.${upgrade}`);
}
export async function assertCanCreateCampaign(providerId: string, plan: Plan) {
  if (!plan.hasCampaigns) throw new PlanLimitError(`O plano ${plan.name} não inclui campanhas.${upgrade}`);
  if (plan.maxCampaignsPerMonth > 0) {
    const from = new Date();
    from.setDate(1);
    from.setHours(0, 0, 0, 0);
    const n = await prisma.campaign.count({ where: { providerId, createdAt: { gte: from } } });
    if (n >= plan.maxCampaignsPerMonth) throw new PlanLimitError(`O plano ${plan.name} permite ${plan.maxCampaignsPerMonth} campanha(s) por mês.${upgrade}`);
  }
}

// ---------- pedidos pelo app: limite mensal, comissão e taxa de pedido extra ----------
function monthStart() {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
}
export async function monthlyOrderCount(providerId: string): Promise<number> {
  return prisma.order.count({ where: { providerId, createdAt: { gte: monthStart() }, status: { not: "CANCELLED" } } });
}
/** Comissão (%) sobre pagamento online: a do plano; se o plano não definir, vale a global do Stripe. */
export function commissionPercentFor(plan: Pick<Plan, "commissionPercent">, globalPercent: number): number {
  const p = Number(plan.commissionPercent);
  return p > 0 ? p : globalPercent;
}
/** Comissão efetiva agora: no teste vale a regra do teste (0% nos primeiros dias, depois a comissão do teste); fora dele, a do plano. */
export async function effectiveCommission(state: PlanState, globalPercent: number): Promise<number> {
  if (state.status === "TRIAL") {
    const s = await getSettings();
    const days = Math.floor((Date.now() - state.subscription.startDate.getTime()) / DAY);
    return days < s.trialCommissionFreeDays ? 0 : s.trialCommissionPercent;
  }
  return commissionPercentFor(state.plan, globalPercent);
}

export interface Results { orders: number; revenue: number; onlineRevenue: number }
/** Resultado do fornecedor pelo app desde uma data (pedidos não cancelados). */
export async function providerResults(providerId: string, since: Date): Promise<Results> {
  const rows = await prisma.order.findMany({ where: { providerId, createdAt: { gte: since }, status: { not: "CANCELLED" } }, select: { totalAmount: true, paymentMethod: true } });
  let revenue = 0;
  let onlineRevenue = 0;
  for (const r of rows) {
    revenue += Number(r.totalAmount);
    if (r.paymentMethod === "ONLINE") onlineRevenue += Number(r.totalAmount);
  }
  return { orders: rows.length, revenue: Math.round(revenue * 100) / 100, onlineRevenue: Math.round(onlineRevenue * 100) / 100 };
}

export interface OrderQuota { used: number; limit: number; extraFee: number; overLimit: boolean; blocked: boolean }
export async function orderQuota(providerId: string, plan: Plan): Promise<OrderQuota> {
  const used = await monthlyOrderCount(providerId);
  const limit = plan.maxOrdersPerMonth;
  const extraFee = Number(plan.extraOrderFee);
  const overLimit = limit > 0 && used >= limit;
  return { used, limit, extraFee, overLimit, blocked: overLimit && extraFee <= 0 };
}
/** Avisa o fornecedor (uma vez por mês) ao chegar a 80% e a 100% do limite. */
export async function notifyOrderUsage(providerId: string, plan: Plan, usedAfter: number): Promise<void> {
  const limit = plan.maxOrdersPerMonth;
  if (limit <= 0) return;
  const level = usedAfter >= limit ? 100 : usedAfter >= Math.ceil(limit * 0.8) ? 80 : 0;
  if (!level) return;
  const title = level === 100 ? "Você atingiu o limite de pedidos do mês" : "Você já usou 80% dos pedidos do mês";
  const users = await providerUserIds(providerId);
  const already = await prisma.notification.count({ where: { userId: { in: users }, title, createdAt: { gte: monthStart() } } });
  if (already > 0) return;
  const extra = Number(plan.extraOrderFee);
  const body = level === 100
    ? extra > 0
      ? `O plano ${plan.name} inclui ${limit} pedidos por mês. Os próximos continuam chegando, com taxa de ${extra.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} por pedido pago online. Subir de plano sai mais barato para quem vende bastante.`
      : `O plano ${plan.name} inclui ${limit} pedidos por mês. Novos pedidos pelo app ficam pausados até o mês seguinte. Suba de plano para continuar recebendo.`
    : `Você usou ${usedAfter} de ${limit} pedidos do plano ${plan.name} neste mês. Veja se vale subir de plano: a comissão também fica menor.`;
  await notify(users, "system", title, body, "/provider/plan");
}

/** Rotina periódica: encerra testes vencidos e avisa 7 e 1 dia antes. Idempotente. */
export async function runSubscriptionMaintenance(): Promise<{ expired: number; reminded: number }> {
  let expired = 0;
  let reminded = 0;
  const now = new Date();
  const due = await prisma.subscription.findMany({ where: { status: "TRIAL", endDate: { lte: now } }, select: { providerId: true } });
  for (const d of due) {
    await downgradeToFree(d.providerId, "trial_ended");
    expired++;
  }
  for (const days of [7, 1]) {
    const upTo = new Date(now.getTime() + days * DAY);
    const subs = await prisma.subscription.findMany({ where: { status: "TRIAL", endDate: { gt: now, lte: upTo } }, select: { providerId: true, startDate: true } });
    for (const s of subs) {
      const title = days === 1 ? "Seu teste termina amanhã" : "Seu teste termina em até 7 dias";
      const users = await providerUserIds(s.providerId);
      const already = await prisma.notification.count({ where: { userId: { in: users }, title, createdAt: { gte: s.startDate } } });
      if (already === 0) {
        await notify(users, "system", title, "Escolha um plano em “Meu plano” para manter pedidos, destaques e relatórios. Sem escolher, sua conta passa ao plano Gratuito.", "/provider/plan");
        reminded++;
      }
    }
  }
  // Balanço do teste: no dia 30 e no dia 50, com os números reais do comerciante
  const trials = await prisma.subscription.findMany({ where: { status: "TRIAL", endDate: { gt: now } }, select: { providerId: true, startDate: true } });
  for (const t of trials) {
    const day = Math.floor((now.getTime() - t.startDate.getTime()) / DAY);
    const mark = day >= 50 ? 50 : day >= 30 ? 30 : 0;
    if (!mark) continue;
    const title = `Seu balanço do teste: dia ${mark}`;
    const users = await providerUserIds(t.providerId);
    if ((await prisma.notification.count({ where: { userId: { in: users }, title, createdAt: { gte: t.startDate } } })) > 0) continue;
    const r = await providerResults(t.providerId, t.startDate);
    const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    const body = r.orders > 0
      ? `Em ${day} dias você recebeu ${r.orders} pedido(s) pelo app, somando ${brl(r.revenue)}. Veja em “Meu plano” quanto cada plano custaria para o seu movimento.`
      : `Ainda não chegaram pedidos pelo app em ${day} dias. Divulgue o QR code do seu cartaz no balcão e nas redes; em “Meu plano” você acompanha seus resultados.`;
    await notify(users, "system", title, body, "/provider/plan");
    reminded++;
  }
  return { expired, reminded };
}
