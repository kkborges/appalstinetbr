import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { getSettings } from "@/lib/settings";

// Painel do vendedor parceiro: link/QR, funil, fornecedores indicados e comissões. Só enxerga o que é dele.
export async function GET() {
  const guard = await requireRole("SELLER");
  if (guard.error) return guard.error;
  const userId = guard.session.user.id;
  const [profile, providers, commissions, settings] = await Promise.all([
    prisma.sellerProfile.findUnique({ where: { userId } }),
    prisma.provider.findMany({
      where: { sellerId: userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true, tradeName: true, legalName: true, neighborhood: true, city: true, state: true, phone: true, isVerified: true, createdAt: true,
        subscription: { select: { status: true, endDate: true, plan: { select: { name: true, slug: true } } } },
        _count: { select: { products: true } },
      },
    }),
    prisma.commission.findMany({
      where: { sellerId: userId },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { provider: { select: { tradeName: true, legalName: true } } },
    }),
    getSettings(),
  ]);
  if (!profile) return NextResponse.json({ error: "Perfil de vendedor não encontrado" }, { status: 404 });
  const sum = (st: string) => commissions.filter((c) => c.status === st).reduce((a, c) => a + Number(c.amount), 0);
  const base = (process.env.NEXTAUTH_URL || "").replace(/\/$/, "");
  return NextResponse.json(
    {
      code: profile.code,
      link: `${base}/r/${profile.code}`,
      isActive: profile.isActive,
      terms: {
        percent: profile.commissionPercent != null ? Number(profile.commissionPercent) : settings.sellerCommissionPercent,
        months: settings.sellerCommissionMonths,
        bounty: profile.activationBounty != null ? Number(profile.activationBounty) : settings.sellerActivationBounty,
        minProducts: settings.sellerActivationProducts,
      },
      stats: {
        visits: profile.visits,
        registered: providers.length,
        activated: commissions.filter((c) => c.type === "ACTIVATION" && c.status !== "CANCELLED").length,
        paying: new Set(commissions.filter((c) => c.type === "SUBSCRIPTION" && c.status !== "CANCELLED").map((c) => c.providerId)).size,
        pending: sum("PENDING"), approved: sum("APPROVED"), paid: sum("PAID"),
      },
      providers: providers.map((p) => ({
        id: p.id, name: p.tradeName || p.legalName, neighborhood: p.neighborhood, city: p.city, state: p.state, phone: p.phone, isVerified: p.isVerified,
        createdAt: p.createdAt, products: p._count.products,
        plan: p.subscription ? { name: p.subscription.plan.name, status: p.subscription.status, endDate: p.subscription.endDate } : null,
      })),
      commissions: commissions.map((c) => ({
        id: c.id, type: c.type, status: c.status, amount: Number(c.amount), baseAmount: c.baseAmount == null ? null : Number(c.baseAmount),
        createdAt: c.createdAt, paidAt: c.paidAt, provider: c.provider.tradeName || c.provider.legalName, note: c.note,
      })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
