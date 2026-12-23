import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { findProviderForUser, requireRole } from "@/lib/api-auth";
import { z } from "zod";
import { getSettings } from "@/lib/settings";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { phoneSchema, cepSchema, ufSchema, emptyToUndefined } from "@/lib/br";
import { notify, providerUserIds } from "@/lib/notify";
import { onlinePaymentsEnabled } from "@/lib/stripe";
import { getPlanState, orderQuota, notifyOrderUsage } from "@/lib/plans";
import type { Plan } from "@prisma/client";

const orderSchema = z.object({
  providerId: z.string().min(1),
  // Somente produto e quantidade: o preço é SEMPRE lido do banco
  items: z
    .array(z.object({ productId: z.string().min(1), quantity: z.number().int().min(1).max(99) }))
    .min(1, "O pedido precisa ter ao menos um item"),
  paymentMethod: z.enum(["CREDIT_CARD", "DEBIT_CARD", "PIX", "CASH_ON_DELIVERY", "ONLINE"]),
  deliveryAddress: z.object({
    street: z.string().trim().min(2, "Informe a rua"),
    number: z.string().trim().min(1, "Informe o número"),
    complement: z.string().optional(),
    neighborhood: z.string().trim().min(2, "Informe o bairro"),
    city: z.string().trim().min(2, "Informe a cidade"),
    state: ufSchema,
    zipCode: cepSchema,
  }),
  clientNotes: z.string().max(500).optional(),
});

class OrderError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export async function POST(request: Request) {
  try {
    const guard = await requireRole("CLIENT");
    if (guard.error) return guard.error;
    const { session } = guard;

    const rl = rateLimit(`order:${session.user.id}`, 30, 60 * 60_000);
    if (!rl.ok) return tooManyRequests(rl.retryAfter, "Muitos pedidos em pouco tempo. Aguarde um pouco.");

    if (!(await getSettings()).ordersEnabled) {
      return NextResponse.json({ error: "Novos pedidos estão temporariamente pausados. Tente novamente mais tarde." }, { status: 503 });
    }

    const data = orderSchema.parse(await request.json().catch(() => null));

    // Junta itens repetidos do mesmo produto
    const wanted = new Map<string, number>();
    for (const i of data.items) wanted.set(i.productId, (wanted.get(i.productId) ?? 0) + i.quantity);

    const onlineOn = await onlinePaymentsEnabled();
    let quotaInfo = null as { plan: Plan; used: number } | null;
    const order = await prisma.$transaction(async (tx) => {
      const provider = await tx.provider.findUnique({
        where: { id: data.providerId },
        select: { id: true, acceptedPayments: true, stripeOnboarded: true, user: { select: { isActive: true } } },
      });
      if (!provider || !provider.user.isActive) throw new OrderError("Fornecedor indisponível", 404);
      const planState = await getPlanState(provider.id);
      if (!planState.plan.hasEcommerce) throw new OrderError("Este fornecedor ainda não recebe pedidos pelo app. Fale direto com ele pelo telefone ou WhatsApp.", 409);
      const quota = await orderQuota(provider.id, planState.plan);
      if (quota.blocked) throw new OrderError("Este fornecedor atingiu o limite de pedidos pelo app neste mês. Fale direto com ele pelo telefone ou WhatsApp.", 409);
      quotaInfo = { plan: planState.plan, used: quota.used + 1 };
      if (data.paymentMethod === "ONLINE" && (!onlineOn || !provider.stripeOnboarded)) throw new OrderError("O pagamento online não está disponível para este fornecedor", 400);
      if (!provider.acceptedPayments.includes(data.paymentMethod)) {
        throw new OrderError("Este fornecedor não aceita a forma de pagamento escolhida", 400);
      }

      const products = await tx.product.findMany({
        where: { id: { in: [...wanted.keys()] }, providerId: provider.id, isActive: true },
      });
      if (products.length !== wanted.size) {
        throw new OrderError("Algum produto não está mais disponível neste fornecedor");
      }

      let total = 0;
      const items = products.map((product) => {
        const quantity = wanted.get(product.id)!;
        if (product.hasStock && (product.stock ?? 0) < quantity) {
          throw new OrderError(`Estoque insuficiente para "${product.name}" (restam ${product.stock ?? 0})`, 409);
        }
        const unitPrice = Number(product.price);
        const subtotal = Math.round(unitPrice * quantity * 100) / 100;
        total += subtotal;
        return { product, quantity, unitPrice, subtotal };
      });

      // Baixa de estoque atômica: só decrementa se ainda houver saldo (evita vender demais)
      for (const it of items) {
        if (it.product.hasStock) {
          const r = await tx.product.updateMany({
            where: { id: it.product.id, stock: { gte: it.quantity } },
            data: { stock: { decrement: it.quantity } },
          });
          if (r.count === 0) throw new OrderError(`Estoque insuficiente para "${it.product.name}"`, 409);
        }
      }

      return tx.order.create({
        data: {
          orderNumber: `ORD-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`,
          clientId: session.user.id,
          providerId: provider.id,
          totalAmount: Math.round(total * 100) / 100,
          status: "PENDING",
          paymentMethod: data.paymentMethod,
          paymentStatus: "PENDING",
          extraFee: quota.overLimit && data.paymentMethod === "ONLINE" ? quota.extraFee : 0,
          deliveryAddress: data.deliveryAddress,
          clientNotes: data.clientNotes,
          items: {
            create: items.map((i) => ({
              productId: i.product.id,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              subtotal: i.subtotal,
            })),
          },
        },
        include: {
          items: { include: { product: { select: { id: true, name: true, images: true } } } },
          provider: { select: { tradeName: true, legalName: true, phone: true, whatsapp: true, pixKey: true } },
        },
      });
    });

    if (quotaInfo) void notifyOrderUsage(order.providerId, quotaInfo.plan, quotaInfo.used);
    void notify(
      await providerUserIds(order.providerId),
      "orders",
      "Novo pedido recebido",
      `Pedido ${order.orderNumber} no valor de ${Number(order.totalAmount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}.`,
      "/provider/orders"
    );

    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    if (error instanceof OrderError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
    }
    console.error("Order creation error:", error);
    return NextResponse.json({ error: "Erro ao criar pedido" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    // Cliente vê os seus; fornecedor (e equipe) vê os do seu negócio; admin vê todos
    const guard = await requireRole("CLIENT", "PROVIDER", "ADMIN");
    if (guard.error) return guard.error;
    const { session } = guard;

    const where: { clientId?: string; providerId?: string } = {};

    if (session.user.role === "CLIENT") {
      where.clientId = session.user.id;
    } else if (session.user.role === "PROVIDER") {
      const provider = await findProviderForUser(session.user.id);
      if (!provider) {
        return NextResponse.json({ error: "Fornecedor não encontrado" }, { status: 404 });
      }
      where.providerId = provider.id;
    } else {
      // Somente o admin pode filtrar por outro fornecedor
      const providerId = new URL(request.url).searchParams.get("providerId");
      if (providerId) where.providerId = providerId;
    }

    const orders = await prisma.order.findMany({
      where,
      include: {
        items: { include: { product: { select: { id: true, name: true, images: true } } } },
        client: { select: { name: true, email: true, phone: true } },
        provider: { select: { id: true, tradeName: true, legalName: true, phone: true, whatsapp: true, pixKey: true } },
        review: { select: { id: true, rating: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ orders });
  } catch (error) {
    console.error("Orders fetch error:", error);
    return NextResponse.json({ error: "Erro ao buscar pedidos" }, { status: 500 });
  }
}
