import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { z } from "zod";
import { notify, providerUserIds } from "@/lib/notify";

const reviewSchema = z.object({
  orderId: z.string().min(1, "Informe o pedido que está sendo avaliado"),
  rating: z.number().int("A nota deve ser um número inteiro").min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

// Somente o cliente que recebeu o pedido pode avaliar, uma vez por pedido
export async function POST(request: Request) {
  try {
    const guard = await requireRole("CLIENT");
    if (guard.error) return guard.error;
    const { session } = guard;

    const data = reviewSchema.parse(await request.json().catch(() => null));

    const order = await prisma.order.findFirst({
      where: { id: data.orderId, clientId: session.user.id },
      include: { review: { select: { id: true } } },
    });
    if (!order) return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
    if (order.status !== "DELIVERED") {
      return NextResponse.json({ error: "Você só pode avaliar pedidos já entregues" }, { status: 409 });
    }
    if (order.review) {
      return NextResponse.json({ error: "Este pedido já foi avaliado" }, { status: 409 });
    }

    const review = await prisma.review.create({
      data: {
        clientId: session.user.id,
        providerId: order.providerId, // o fornecedor vem do pedido, nunca do cliente
        orderId: order.id,
        rating: data.rating,
        comment: data.comment || null,
        isApproved: true,
      },
      include: { client: { select: { name: true, image: true } } },
    });

    void notify(await providerUserIds(order.providerId), "reviews", "Nova avaliação", `Um cliente avaliou o pedido ${order.orderNumber} com ${data.rating} estrela(s).`, "/provider/dashboard");

    return NextResponse.json({ review }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
    }
    console.error("Review creation error:", error);
    return NextResponse.json({ error: "Erro ao criar avaliação" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const providerId = searchParams.get("providerId");

    if (!providerId) {
      return NextResponse.json(
        { error: "providerId é obrigatório" },
        { status: 400 }
      );
    }

    const reviews = await prisma.review.findMany({
      where: {
        providerId,
        isApproved: true,
      },
      include: {
        client: {
          select: {
            name: true,
            image: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    // Calculate average rating
    const avgRating =
      reviews.length > 0
        ? reviews.reduce((sum: number, r: { rating: number }) => sum + r.rating, 0) / reviews.length
        : 0;

    return NextResponse.json({
      reviews,
      avgRating: Math.round(avgRating * 10) / 10,
      totalReviews: reviews.length,
    });
  } catch (error) {
    console.error("Reviews fetch error:", error);
    return NextResponse.json({ error: "Erro ao buscar avaliações" }, { status: 500 });
  }
}
