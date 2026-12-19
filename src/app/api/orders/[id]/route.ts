import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getProviderContext, requireRole } from "@/lib/api-auth";
import { CLIENT_CANCELLABLE, PROVIDER_TRANSITIONS, ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/orders";
import { notify, providerUserIds } from "@/lib/notify";

const schema = z.object({
  status: z.enum(["PENDING", "CONFIRMED", "PREPARING", "READY_FOR_PICKUP", "IN_TRANSIT", "DELIVERED", "CANCELLED"]).optional(),
  paymentStatus: z.enum(["PENDING", "COMPLETED"]).optional(),
  trackingCode: z.string().max(100).optional(),
  providerNotes: z.string().max(500).optional(),
});

const include = {
  items: { include: { product: { select: { id: true, name: true, images: true } } } },
  client: { select: { name: true, email: true, phone: true } },
  provider: { select: { id: true, tradeName: true, legalName: true, phone: true, whatsapp: true, pixKey: true } },
  review: { select: { id: true, rating: true } },
} as const;

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const guard = await requireRole("CLIENT", "PROVIDER", "ADMIN");
    if (guard.error) return guard.error;
    const { session } = guard;
    const { id } = await params;

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
    }
    const { status, paymentStatus, trackingCode, providerNotes } = parsed.data;

    const order = await prisma.order.findUnique({ where: { id }, include: { items: true } });
    if (!order) return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
    const current = order.status as OrderStatus;

    if (session.user.role === "CLIENT") {
      // O cliente só pode cancelar o próprio pedido, antes do preparo
      if (order.clientId !== session.user.id) {
        return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
      }
      if (status !== "CANCELLED" || paymentStatus || trackingCode || providerNotes) {
        return NextResponse.json({ error: "O cliente só pode cancelar o pedido" }, { status: 403 });
      }
      if (!CLIENT_CANCELLABLE.includes(current)) {
        return NextResponse.json(
          { error: `Não é mais possível cancelar: o pedido está "${ORDER_STATUS_LABEL[current]}". Fale com o fornecedor.` },
          { status: 409 }
        );
      }
    } else if (session.user.role === "PROVIDER") {
      const ctx = await getProviderContext(session.user.id);
      if (!ctx || ctx.provider.id !== order.providerId) {
        return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
      }
      if (ctx.memberRole === "VIEWER") {
        return NextResponse.json({ error: "Seu perfil é somente leitura" }, { status: 403 });
      }
    }

    if (status && session.user.role !== "CLIENT") {
      if (!PROVIDER_TRANSITIONS[current].includes(status)) {
        return NextResponse.json(
          { error: `Transição inválida: de "${ORDER_STATUS_LABEL[current]}" para "${ORDER_STATUS_LABEL[status]}"` },
          { status: 409 }
        );
      }
    }

    const cancelling = status === "CANCELLED" && current !== "CANCELLED";

    const updated = await prisma.$transaction(async (tx) => {
      if (cancelling) {
        // Devolve ao estoque os itens de produtos com controle de estoque
        for (const item of order.items) {
          await tx.product.updateMany({
            where: { id: item.productId, hasStock: true },
            data: { stock: { increment: item.quantity } },
          });
        }
      }
      return tx.order.update({
        where: { id },
        data: {
          ...(status && { status }),
          ...(paymentStatus && { paymentStatus }),
          ...(trackingCode !== undefined && { trackingCode }),
          ...(providerNotes !== undefined && { providerNotes }),
          ...(status === "DELIVERED" && { deliveredAt: new Date() }),
        },
        include,
      });
    });

    if (status && status !== current) {
      if (session.user.role === "CLIENT") {
        void notify(await providerUserIds(order.providerId), "orders", "Pedido cancelado pelo cliente", `O pedido ${order.orderNumber} foi cancelado.`, "/provider/orders");
      } else {
        void notify([order.clientId], "orders", `Pedido ${ORDER_STATUS_LABEL[status as OrderStatus].toLowerCase()}`, `O seu pedido ${order.orderNumber} agora está: ${ORDER_STATUS_LABEL[status as OrderStatus]}.`, "/marketplace/orders");
      }
    }

    return NextResponse.json({ order: updated });
  } catch (error) {
    console.error("Order update error:", error);
    return NextResponse.json({ error: "Erro ao atualizar pedido" }, { status: 500 });
  }
}
