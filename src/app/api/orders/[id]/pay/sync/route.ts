import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { markOrderPaid } from "@/lib/payments";
import { getStripeConfig, stripeCall } from "@/lib/stripe";

// Confere no Stripe se o pedido do cliente já foi pago (plano B caso o webhook demore).
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("CLIENT");
  if (guard.error) return guard.error;
  const { id } = await params;
  const order = await prisma.order.findUnique({ where: { id } });
  if (!order || order.clientId !== guard.session.user.id) return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
  if (order.paymentMethod !== "ONLINE" || !order.paymentId || order.paymentStatus === "COMPLETED" || order.paymentStatus === "REFUNDED") {
    return NextResponse.json({ paymentStatus: order.paymentStatus });
  }
  const cfg = await getStripeConfig();
  if (!cfg) return NextResponse.json({ paymentStatus: order.paymentStatus });
  try {
    const cs = await stripeCall<{ id: string; payment_status: string; amount_total: number | null; currency: string | null }>(cfg, "GET", `/v1/checkout/sessions/${encodeURIComponent(order.paymentId)}`);
    if (cs.payment_status === "paid") await markOrderPaid(order.id, cs);
  } catch {
    /* mantém o estado atual */
  }
  const fresh = await prisma.order.findUnique({ where: { id }, select: { paymentStatus: true } });
  return NextResponse.json({ paymentStatus: fresh?.paymentStatus });
}
