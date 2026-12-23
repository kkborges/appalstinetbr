import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { onlinePaymentsEnabled } from "@/lib/stripe";
import { getPlanState } from "@/lib/plans";

// Página pública do fornecedor: somente campos seguros (sem documento, email ou userId)
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const provider = await prisma.provider.findFirst({
    where: { id, user: { isActive: true } },
    select: {
      id: true,
      tradeName: true,
      legalName: true,
      description: true,
      logo: true,
      coverImage: true,
      street: true,
      number: true,
      neighborhood: true,
      city: true,
      state: true,
      latitude: true,
      longitude: true,
      phone: true,
      whatsapp: true,
      website: true,
      instagram: true,
      facebook: true,
      businessHours: true,
      acceptedPayments: true,
      stripeOnboarded: true,
      isVerified: true,
      categories: { select: { category: { select: { id: true, name: true, icon: true } } } },
      products: {
        where: { isActive: true },
        orderBy: [{ isFeatured: "desc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          description: true,
          price: true,
          images: true,
          hasStock: true,
          stock: true,
          isFeatured: true,
          category: { select: { id: true, name: true } },
        },
      },
    },
  });
  if (!provider) return NextResponse.json({ error: "Fornecedor não encontrado" }, { status: 404 });
  const onlineOn = await onlinePaymentsEnabled();

  const agg = await prisma.review.aggregate({
    where: { providerId: id, isApproved: true },
    _avg: { rating: true },
    _count: { rating: true },
  });

  return NextResponse.json({
    provider: {
      ...provider,
      canOrder: (await getPlanState(provider.id)).plan.hasEcommerce,
      acceptedPayments: onlineOn && provider.stripeOnboarded ? provider.acceptedPayments : provider.acceptedPayments.filter((m) => m !== "ONLINE"),
      products: provider.products.map((p) => ({ ...p, price: Number(p.price) })),
      avgRating: agg._avg.rating ? Math.round(agg._avg.rating * 10) / 10 : 0,
      reviewsCount: agg._count.rating,
    },
  });
}
