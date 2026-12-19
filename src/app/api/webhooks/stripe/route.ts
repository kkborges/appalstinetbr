import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { markOrderPaid } from "@/lib/payments";
import { getStripeConfig, stripeCall, verifyStripeSignature } from "@/lib/stripe";

// Webhook do Stripe. NUNCA processa sem assinatura válida.
export async function POST(request: Request) {
  const cfg = await getStripeConfig();
  if (!cfg?.webhookSecret) return NextResponse.json({ error: "Webhook não configurado" }, { status: 503 });
  const raw = await request.text();
  if (!verifyStripeSignature(raw, request.headers.get("stripe-signature"), cfg.webhookSecret)) {
    return NextResponse.json({ error: "Assinatura inválida" }, { status: 400 });
  }
  let event: any;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Corpo inválido" }, { status: 400 });
  }
  const obj = event?.data?.object ?? {};
  const orderId: string | undefined = obj.client_reference_id || obj.metadata?.orderId;

  if (orderId && typeof obj.id === "string") {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        if (obj.payment_status === "paid") {
          const r = await markOrderPaid(orderId, obj);
          if (r === "cancelled" && typeof obj.payment_intent === "string") {
            // Cliente pagou um pedido que já tinha sido cancelado: devolve o dinheiro
            try {
              await stripeCall(cfg, "POST", "/v1/refunds", { payment_intent: obj.payment_intent, reverse_transfer: "true", refund_application_fee: "true" }, `refund-late-${orderId}`);
              await prisma.order.updateMany({ where: { id: orderId, paymentId: obj.id }, data: { paymentStatus: "REFUNDED" } });
            } catch (e) {
              console.error("late refund failed for order", orderId, (e as Error).message);
              return NextResponse.json({ error: "refund failed" }, { status: 500 }); // Stripe tenta de novo
            }
          }
        }
        break;
      case "checkout.session.async_payment_failed":
      case "checkout.session.expired":
        // volta a PENDENTE para o cliente poder tentar de novo
        await prisma.order.updateMany({ where: { id: orderId, paymentId: obj.id, paymentStatus: "PROCESSING" }, data: { paymentStatus: "PENDING" } });
        break;
    }
  }
  return NextResponse.json({ received: true });
}
