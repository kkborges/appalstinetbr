import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";

// Lista categorias com contagens (somente ADMIN)
export async function GET() {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;

  const categories = await prisma.category.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    include: {
      subcategories: {
        orderBy: [{ order: "asc" }, { name: "asc" }],
        include: { _count: { select: { products: true } } },
      },
      _count: { select: { products: true, providers: true, subcategories: true } },
    },
  });
  return NextResponse.json({ categories });
}
