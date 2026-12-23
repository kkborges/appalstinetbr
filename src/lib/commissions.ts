import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { notify } from "@/lib/notify";

const MONTH_MS = 30 * 86_400_000;
const money = (n: number) => Math.round(n * 100) / 100;

export function generateSellerCode(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, 6) || "VEND";
  const rand = Array.from({ length: 4 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]).join("");
  return `${base}-${rand}`;
}

/** Valida e normaliza um código de indicação; devolve o vendedor ativo ou null. */
export async function findSellerByCode(code: unknown) {
  if (typeof code !== "string") return null;
  const c = code.trim().toUpperCase();
  if (!/^[A-Z]{1,8}-[A-Z0-9]{4}$/.test(c)) return null;
  const p = await prisma.sellerProfile.findUnique({ where: { code: c }, include: { user: { select: { id: true, isActive: true } } } });
  return p && p.isActive && p.user.isActive ? p : null;
}

async function terms(sellerUserId: string) {
  const [s, profile] = await Promise.all([getSettings(), prisma.sellerProfile.findUnique({ where: { userId: sellerUserId } })]);
  return {
    percent: profile?.commissionPercent != null ? Number(profile.commissionPercent) : s.sellerCommissionPercent,
    months: s.sellerCommissionMonths,
    bounty: profile?.activationBounty != null ? Number(profile.activationBounty) : s.sellerActivationBounty,
    minProducts: s.sellerActivationProducts,
  };
}

/** Fornecedor "ativado" = tem o mínimo de produtos cadastrados. Gera o bônus do vendedor uma única vez (fica PENDENTE para conferência). */
export async function checkActivation(providerId: string): Promise<boolean> {
  try {
    const provider = await prisma.provider.findUnique({ where: { id: providerId }, select: { sellerId: true, tradeName: true, legalName: true } });
    if (!provider?.sellerId) return false;
    const t = await terms(provider.sellerId);
    if (t.bounty <= 0) return false;
    const products = await prisma.product.count({ where: { providerId } });
    if (products < t.minProducts) return false;
    const r = await prisma.commission.createMany({
      data: [{ sellerId: provider.sellerId, providerId, type: "ACTIVATION", amount: t.bounty, reference: "activation", note: `Fornecedor ativado com ${products} produtos` }],
      skipDuplicates: true,
    });
    if (r.count > 0) {
      void notify([provider.sellerId], "system", "Fornecedor ativado!", `${provider.tradeName || provider.legalName} cadastrou os primeiros produtos. Bônus de R$ ${t.bounty.toFixed(2).replace(".", ",")} em análise.`, "/seller/dashboard");
    }
    return r.count > 0;
  } catch (e) {
    console.error("checkActivation error:", (e as Error).message);
    return false;
  }
}

/**
 * Comissão sobre uma mensalidade paga. Vale por `months` meses a partir da PRIMEIRA mensalidade paga do fornecedor.
 * `reference` identifica a cobrança (id da fatura) e impede duplicar.
 */
export async function recordSubscriptionPayment(providerId: string, paidAmount: number, reference: string, note?: string): Promise<number> {
  try {
    if (!(paidAmount > 0)) return 0;
    const provider = await prisma.provider.findUnique({ where: { id: providerId }, select: { sellerId: true, tradeName: true, legalName: true } });
    if (!provider?.sellerId) return 0;
    const t = await terms(provider.sellerId);
    if (t.percent <= 0 || t.months <= 0) return 0;
    const first = await prisma.commission.findFirst({ where: { providerId, type: "SUBSCRIPTION" }, orderBy: { createdAt: "asc" }, select: { createdAt: true } });
    if (first && Date.now() > first.createdAt.getTime() + t.months * MONTH_MS) return 0; // fora da janela
    const amount = money((paidAmount * t.percent) / 100);
    if (amount <= 0) return 0;
    const r = await prisma.commission.createMany({
      data: [{ sellerId: provider.sellerId, providerId, type: "SUBSCRIPTION", amount, baseAmount: money(paidAmount), percent: t.percent, reference, note: note ?? null }],
      skipDuplicates: true,
    });
    return r.count > 0 ? amount : 0;
  } catch (e) {
    console.error("recordSubscriptionPayment error:", (e as Error).message);
    return 0;
  }
}
