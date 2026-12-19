import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";

export async function GET() {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const plans = await prisma.plan.findMany({ orderBy: { order: "asc" }, include: { _count: { select: { subscriptions: true } } } });
  return NextResponse.json({ plans: plans.map((p) => ({ ...p, price: Number(p.price), commissionPercent: Number(p.commissionPercent), extraOrderFee: Number(p.extraOrderFee) })) }, { headers: { "Cache-Control": "no-store" } });
}
