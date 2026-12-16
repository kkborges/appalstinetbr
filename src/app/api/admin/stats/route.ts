import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { growth, lastMonths, monthKey, monthStart } from "@/lib/stats";

const num = (v: unknown) => (v == null ? 0 : Number(v));

// Estatísticas reais da plataforma para dashboard e analytics (somente ADMIN)
export async function GET(request: Request) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;

  const monthsParam = Number.parseInt(new URL(request.url).searchParams.get("months") ?? "6", 10);
  const months = Math.min(Math.max(Number.isFinite(monthsParam) ? monthsParam : 6, 1), 12);

  const now = new Date();
  const thisStart = monthStart(now);
  const prevStart = monthStart(now, -1);
  const series = lastMonths(now, months);
  const seriesStart = series[0].start;
  const range = (gte: Date, lt?: Date) => ({ gte, ...(lt && { lt }) });

  const [
    providersTotal, providersVerified, providersPending, providersInactive,
    usersByRole, usersInactive,
    ordersByStatus,
    revAll, revThis, revPrev,
    newUsersThis, newUsersPrev, newProvThis, newProvPrev, ordersThis, ordersPrev,
    seriesOrders, seriesUsers, seriesProviders,
    topProvidersRaw, itemsDelivered, categories,
    pendingList, lastOrders, lastProviders, lastUsers,
  ] = await Promise.all([
    prisma.provider.count(),
    prisma.provider.count({ where: { isVerified: true, user: { isActive: true } } }),
    prisma.provider.count({ where: { isVerified: false, user: { isActive: true } } }),
    prisma.provider.count({ where: { user: { isActive: false } } }),
    prisma.user.groupBy({ by: ["role"], _count: { _all: true } }),
    prisma.user.count({ where: { isActive: false } }),
    prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.order.aggregate({ where: { status: "DELIVERED" }, _sum: { totalAmount: true }, _count: { _all: true } }),
    prisma.order.aggregate({ where: { status: "DELIVERED", deliveredAt: range(thisStart) }, _sum: { totalAmount: true } }),
    prisma.order.aggregate({ where: { status: "DELIVERED", deliveredAt: range(prevStart, thisStart) }, _sum: { totalAmount: true } }),
    prisma.user.count({ where: { createdAt: range(thisStart) } }),
    prisma.user.count({ where: { createdAt: range(prevStart, thisStart) } }),
    prisma.provider.count({ where: { createdAt: range(thisStart) } }),
    prisma.provider.count({ where: { createdAt: range(prevStart, thisStart) } }),
    prisma.order.count({ where: { createdAt: range(thisStart), status: { not: "CANCELLED" } } }),
    prisma.order.count({ where: { createdAt: range(prevStart, thisStart), status: { not: "CANCELLED" } } }),
    prisma.order.findMany({
      where: { OR: [{ createdAt: range(seriesStart) }, { deliveredAt: range(seriesStart) }] },
      select: { createdAt: true, deliveredAt: true, status: true, totalAmount: true },
    }),
    prisma.user.findMany({ where: { createdAt: range(seriesStart) }, select: { createdAt: true } }),
    prisma.provider.findMany({ where: { createdAt: range(seriesStart) }, select: { createdAt: true } }),
    prisma.order.groupBy({
      by: ["providerId"],
      where: { status: "DELIVERED" },
      _sum: { totalAmount: true },
      _count: { _all: true },
      orderBy: { _sum: { totalAmount: "desc" } },
      take: 5,
    }),
    prisma.orderItem.findMany({
      where: { order: { status: "DELIVERED" } },
      select: { orderId: true, subtotal: true, product: { select: { category: { select: { id: true } } } } },
    }),
    prisma.category.findMany({
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { id: true, name: true, icon: true, _count: { select: { providers: true, products: true } } },
    }),
    prisma.provider.findMany({
      where: { isVerified: false, user: { isActive: true } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, tradeName: true, legalName: true, city: true, state: true, createdAt: true, categories: { take: 1, select: { category: { select: { name: true } } } } },
    }),
    prisma.order.findMany({ orderBy: { createdAt: "desc" }, take: 6, select: { orderNumber: true, status: true, createdAt: true, provider: { select: { tradeName: true, legalName: true } } } }),
    prisma.provider.findMany({ orderBy: { createdAt: "desc" }, take: 4, select: { tradeName: true, legalName: true, createdAt: true, isVerified: true } }),
    prisma.user.findMany({ where: { role: "CLIENT" }, orderBy: { createdAt: "desc" }, take: 4, select: { name: true, createdAt: true } }),
  ]);

  // Séries mensais
  const idx = new Map(series.map((s, i) => [s.key, i]));
  const monthly = series.map((s) => ({ month: s.label, revenue: 0, orders: 0, newUsers: 0, newProviders: 0 }));
  for (const o of seriesOrders) {
    const created = idx.get(monthKey(o.createdAt));
    if (created !== undefined && o.status !== "CANCELLED") monthly[created].orders += 1;
    if (o.status === "DELIVERED" && o.deliveredAt) {
      const delivered = idx.get(monthKey(o.deliveredAt));
      if (delivered !== undefined) monthly[delivered].revenue += num(o.totalAmount);
    }
  }
  for (const u of seriesUsers) { const i = idx.get(monthKey(u.createdAt)); if (i !== undefined) monthly[i].newUsers += 1; }
  for (const p of seriesProviders) { const i = idx.get(monthKey(p.createdAt)); if (i !== undefined) monthly[i].newProviders += 1; }

  // Top fornecedores
  const provNames = await prisma.provider.findMany({
    where: { id: { in: topProvidersRaw.map((t) => t.providerId) } },
    select: { id: true, tradeName: true, legalName: true },
  });
  const topProviders = topProvidersRaw.map((t) => {
    const p = provNames.find((x) => x.id === t.providerId);
    return { id: t.providerId, name: p?.tradeName || p?.legalName || "—", revenue: num(t._sum.totalAmount), orders: t._count._all };
  });

  // Categorias: receita (itens entregues) e pedidos distintos
  const catAgg = new Map<string, { revenue: number; orders: Set<string> }>();
  for (const it of itemsDelivered) {
    const cid = it.product.category?.id;
    if (!cid) continue;
    const a = catAgg.get(cid) ?? { revenue: 0, orders: new Set<string>() };
    a.revenue += num(it.subtotal);
    a.orders.add(it.orderId);
    catAgg.set(cid, a);
  }
  const totalCatRevenue = [...catAgg.values()].reduce((s, a) => s + a.revenue, 0);
  const topCategories = categories
    .map((c) => {
      const a = catAgg.get(c.id);
      return {
        id: c.id, name: c.name, icon: c.icon,
        providers: c._count.providers, products: c._count.products,
        orders: a?.orders.size ?? 0, revenue: a?.revenue ?? 0,
        share: totalCatRevenue > 0 && a ? Math.round((a.revenue / totalCatRevenue) * 100) : 0,
      };
    })
    .sort((a, b) => b.revenue - a.revenue || b.providers - a.providers)
    .slice(0, 6);

  const statusCount = Object.fromEntries(ordersByStatus.map((o) => [o.status, o._count._all])) as Record<string, number>;
  const ordersTotal = Object.values(statusCount).reduce((s, n) => s + n, 0);
  const open = ["PENDING", "CONFIRMED", "PREPARING", "READY_FOR_PICKUP", "IN_TRANSIT"].reduce((s, k) => s + (statusCount[k] ?? 0), 0);
  const roleCount = Object.fromEntries(usersByRole.map((u) => [u.role, u._count._all])) as Record<string, number>;
  const usersTotal = Object.values(roleCount).reduce((s, n) => s + n, 0);
  const deliveredCount = revAll._count._all;
  const revenueTotal = num(revAll._sum.totalAmount);

  const providerName = (p: { tradeName: string | null; legalName: string }) => p.tradeName || p.legalName;
  const activity = [
    ...lastOrders.map((o) => ({ at: o.createdAt, type: "order", status: o.status === "DELIVERED" ? "completed" : o.status === "CANCELLED" ? "rejected" : "pending", message: `Pedido ${o.orderNumber} — ${providerName(o.provider)} (${o.status === "DELIVERED" ? "entregue" : o.status === "CANCELLED" ? "cancelado" : "em andamento"})` })),
    ...lastProviders.map((p) => ({ at: p.createdAt, type: "provider", status: p.isVerified ? "completed" : "pending", message: `Fornecedor cadastrado: ${providerName(p)}${p.isVerified ? "" : " (aguardando verificação)"}` })),
    ...lastUsers.map((u) => ({ at: u.createdAt, type: "user", status: "info", message: `Novo cliente: ${u.name.split(" ")[0]}` })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 8)
    .map((a) => ({ ...a, at: a.at.toISOString() }));

  return NextResponse.json({
    generatedAt: now.toISOString(),
    providers: { total: providersTotal, verified: providersVerified, pending: providersPending, inactive: providersInactive, newThisMonth: newProvThis, growth: growth(newProvThis, newProvPrev) },
    users: { total: usersTotal, clients: roleCount.CLIENT ?? 0, providers: roleCount.PROVIDER ?? 0, admins: roleCount.ADMIN ?? 0, fiscals: roleCount.FISCAL ?? 0, inactive: usersInactive, newThisMonth: newUsersThis, growth: growth(newUsersThis, newUsersPrev) },
    orders: { total: ordersTotal, open, delivered: deliveredCount, cancelled: statusCount.CANCELLED ?? 0, createdThisMonth: ordersThis, growth: growth(ordersThis, ordersPrev) },
    revenue: { total: revenueTotal, thisMonth: num(revThis._sum.totalAmount), growth: growth(num(revThis._sum.totalAmount), num(revPrev._sum.totalAmount)), avgTicket: deliveredCount ? revenueTotal / deliveredCount : 0 },
    monthly,
    topProviders,
    topCategories,
    pendingProviders: pendingList.map((p) => ({ id: p.id, name: providerName(p), city: `${p.city}/${p.state}`, category: p.categories[0]?.category.name ?? null, createdAt: p.createdAt.toISOString() })),
    activity,
  });
}
