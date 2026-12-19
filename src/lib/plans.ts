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
  return { expired, reminded };
}
