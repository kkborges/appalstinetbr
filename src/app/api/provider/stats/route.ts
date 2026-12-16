import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireProvider } from "@/lib/api-auth";
import { lastMonths, monthKey, monthStart } from "@/lib/stats";

const num = (v: unknown) => (v == null ? 0 : Number(v));

// Estatísticas reais do fornecedor logado (dono ou equipe)
export async function GET() {
  const ctx = await requireProvider("read");
  if (ctx.error) return ctx.error;
  const providerId = ctx.provider.id;

  const now = new Date();
  const thisStart = monthStart(now);
  const days30 = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
  const series = lastMonths(now, 6);

  const [
    productsTotal, productsActive, lowStock,
    ordersByStatus, delivered, deliveredThis, deliveredSeries,
    views, contacts, ratingAgg, recentOrders, topItems,
  ] = await Promise.all([
    prisma.product.count({ where: { providerId } }),
    prisma.product.count({ where: { providerId, isActive: true } }),
    prisma.product.findMany({
      where: { providerId, isActive: true, hasStock: true, stock: { lte: 5 } },
      orderBy: { stock: "asc" },
      take: 5,
      select: { id: true, name: true, stock: true },
    }),
    prisma.order.groupBy({ by: ["status"], where: { providerId }, _count: { _all: true } }),
    prisma.order.aggregate({ where: { providerId, status: "DELIVERED" }, _sum: { totalAmount: true }, _count: { _all: true } }),
    prisma.order.aggregate({ where: { providerId, status: "DELIVERED", deliveredAt: { gte: thisStart } }, _sum: { totalAmount: true } }),
    prisma.order.findMany({ where: { providerId, status: "DELIVERED", deliveredAt: { gte: series[0].start } }, select: { deliveredAt: true, totalAmount: true } }),
    prisma.interaction.count({ where: { providerId, type: "VIEW", createdAt: { gte: days30 } } }),
    prisma.interaction.count({ where: { providerId, type: { in: ["CALL", "WHATSAPP"] }, createdAt: { gte: days30 } } }),
    prisma.review.aggregate({ where: { providerId, isApproved: true }, _avg: { rating: true }, _count: { rating: true } }),
    prisma.order.findMany({
      where: { providerId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, orderNumber: true, status: true, totalAmount: true, createdAt: true, client: { select: { name: true } } },
    }),
    prisma.orderItem.groupBy({
      by: ["productId"],
      where: { order: { providerId, status: { not: "CANCELLED" } } },
      _sum: { quantity: true, subtotal: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 5,
    }),
  ]);

  const names = await prisma.product.findMany({ where: { id: { in: topItems.map((t) => t.productId) } }, select: { id: true, name: true } });
  const idx = new Map(series.map((s, i) => [s.key, i]));
  const monthly = series.map((s) => ({ month: s.label, revenue: 0 }));
  for (const o of deliveredSeries) {
    const i = o.deliveredAt ? idx.get(monthKey(o.deliveredAt)) : undefined;
    if (i !== undefined) monthly[i].revenue += num(o.totalAmount);
  }

  const status = Object.fromEntries(ordersByStatus.map((o) => [o.status, o._count._all])) as Record<string, number>;
  const ordersTotal = Object.values(status).reduce((s, n) => s + n, 0);
  const open = ["PENDING", "CONFIRMED", "PREPARING", "READY_FOR_PICKUP", "IN_TRANSIT"].reduce((s, k) => s + (status[k] ?? 0), 0);
  const revenueTotal = num(delivered._sum.totalAmount);

  return NextResponse.json({
    products: { total: productsTotal, active: productsActive, lowStock },
    orders: { total: ordersTotal, open, pending: status.PENDING ?? 0, delivered: delivered._count._all, cancelled: status.CANCELLED ?? 0 },
    revenue: { total: revenueTotal, thisMonth: num(deliveredThis._sum.totalAmount), avgTicket: delivered._count._all ? revenueTotal / delivered._count._all : 0 },
    visibility: { views30: views, contacts30: contacts },
    rating: { avg: ratingAgg._avg.rating ? Math.round(ratingAgg._avg.rating * 10) / 10 : 0, count: ratingAgg._count.rating },
    recentOrders: recentOrders.map((o) => ({ id: o.id, orderNumber: o.orderNumber, status: o.status, total: num(o.totalAmount), createdAt: o.createdAt.toISOString(), client: o.client.name.split(" ")[0] })),
    topProducts: topItems.map((t) => ({ id: t.productId, name: names.find((n) => n.id === t.productId)?.name ?? "—", quantity: t._sum.quantity ?? 0, revenue: num(t._sum.subtotal) })),
    monthly,
  });
}
