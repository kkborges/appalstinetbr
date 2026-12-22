import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { getPlanState, effectiveCommission } from "@/lib/plans";
import { feeCents, getStripeConfig, stripeCall, StripeError } from "@/lib/stripe";

// Cria uma sessão do Stripe Checkout para o pedido ONLINE do próprio cliente e devolve o endereço para pagar.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("CLIENT");
  if (guard.error) return guard.error;
  const rl = rateLimit(`pay:${guard.session.user.id}`, 20, 60 * 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);
  const { id } = await params;

  const order = await prisma.order.findUnique({
    where: { id },
    include: { provider: { select: { stripeAccountId: true, stripeOnboarded: true } }, items: { include: { product: { select: { name: true } } } } },
  });
  if (!order || order.clientId !== guard.session.user.id) return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
  if (order.paymentMethod !== "ONLINE") return NextResponse.json({ error: "Este pedido não é de pagamento online" }, { status: 409 });
  if (order.status === "CANCELLED") return NextResponse.json({ error: "Pedido cancelado" }, { status: 409 });
  if (order.paymentStatus === "COMPLETED" || order.paymentStatus === "REFUNDED") return NextResponse.json({ error: "Este pedido já foi pago" }, { status: 409 });

  if (!order.provider.stripeAccountId || !order.provider.stripeOnboarded) {
    return NextResponse.json({ error: "O fornecedor ainda não está habilitado para receber pagamentos online." }, { status: 409 });
  }
  const cfg = await getStripeConfig();
  if (!cfg) return NextResponse.json({ error: "O pagamento online não está disponível no momento." }, { status: 503 });
  const base = (process.env.NEXTAUTH_URL || "").replace(/\/$/, "");
  if (!base) return NextResponse.json({ error: "Servidor sem endereço público configurado." }, { status: 500 });

  // O valor vem sempre do banco (preço do pedido), nunca do navegador
  const form: Record<string, string> = {
    mode: "payment",
    client_reference_id: order.id,
    "metadata[orderId]": order.id,
    "metadata[orderNumber]": order.orderNumber,
    "payment_intent_data[metadata][orderId]": order.id,
    // Pagamento vai direto para a conta Stripe do fornecedor; a plataforma retém a comissão
    "payment_intent_data[transfer_data][destination]": order.provider.stripeAccountId,
    success_url: `${base}/marketplace/orders?paid=${encodeURIComponent(order.orderNumber)}`,
    cancel_url: `${base}/marketplace/orders`,
  };
  order.items.forEach((it, i) => {
    form[`line_items[${i}][quantity]`] = String(it.quantity);
    form[`line_items[${i}][price_data][currency]`] = "brl";
    form[`line_items[${i}][price_data][unit_amount]`] = String(Math.round(Number(it.unitPrice) * 100));
    form[`line_items[${i}][price_data][product_data][name]`] = it.product.name.slice(0, 120);
  });
  const totalCents = Math.round(Number(order.totalAmount) * 100);
  const state = await getPlanState(order.providerId);
  // Comissão vigente (regra do teste ou do plano) + taxa de pedido extra (se passou do limite mensal); nunca passa do total
  const fee = Math.min(totalCents, feeCents(totalCents, await effectiveCommission(state, cfg.feePercent)) + Math.round(Number(order.extraFee) * 100));
  if (fee > 0) form["payment_intent_data[application_fee_amount]"] = String(fee);
  try {
    const cs = await stripeCall<{ id: string; url: string }>(cfg, "POST", "/v1/checkout/sessions", form);
    await prisma.order.update({ where: { id: order.id }, data: { paymentId: cs.id, paymentStatus: "PROCESSING", platformFee: fee / 100 } });
    return NextResponse.json({ url: cs.url });
  } catch (e) {
    const status = e instanceof StripeError ? e.status : 500;
    return NextResponse.json({ error: (e as Error).message }, { status });
  }
}
