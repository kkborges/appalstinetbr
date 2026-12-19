import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";

// Lista todos os fornecedores (somente ADMIN)
export async function GET() {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;

  const providers = await prisma.provider.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      user: { select: { id: true, name: true, email: true, isActive: true } },
      categories: { include: { category: { select: { id: true, name: true, icon: true } } } },
      subscription: { include: { plan: { select: { name: true, slug: true } } } },
      _count: { select: { products: true, orders: true, reviews: true } },
    },
  });
  return NextResponse.json({ providers });
}
