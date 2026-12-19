import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { markOrderPaid } from "@/lib/payments";
import { recordSubscriptionPayment } from "@/lib/commissions";
import { downgradeToFree } from "@/lib/plans";
import { notify, providerUserIds } from "@/lib/notify";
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

  // ---- Assinaturas dos fornecedores (planos) ----
  if (event.type === "checkout.session.completed" && obj.mode === "subscription" && obj.metadata?.kind === "subscription") {
    await onSubscriptionCheckout(obj);
    return NextResponse.json({ received: true });
  }
  if (event.type === "invoice.paid") {
    await onInvoicePaid(obj);
    return NextResponse.json({ received: true });
  }
  if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted" || event.type === "invoice.payment_failed") {
    await onSubscriptionChange(event.type, obj);
    return NextResponse.json({ received: true });
  }

  if (event.type.startsWith("checkout.session.") && obj.mode !== "subscription" && orderId && typeof obj.id === "string") {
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

const MONTH = 30 * 86_400_000;

/** Pagou a primeira cobrança do plano: ativa a assinatura. Idempotente. */
async function onSubscriptionCheckout(obj: any) {
  const providerId: string | undefined = obj.metadata?.providerId;
  const planSlug: string | undefined = obj.metadata?.planSlug;
  if (!providerId || !planSlug || obj.payment_status === "unpaid") return;
  const plan = await prisma.plan.findUnique({ where: { slug: planSlug } });
  const sub = await prisma.subscription.findUnique({ where: { providerId } });
  if (!plan || !sub) return;
  const now = new Date();
  await prisma.subscription.update({
    where: { providerId },
    data: {
      planId: plan.id,
      status: "ACTIVE",
      startDate: sub.subscriptionId === obj.subscription ? sub.startDate : now,
      endDate: null,
      nextBillingDate: new Date(now.getTime() + MONTH),
      subscriptionId: typeof obj.subscription === "string" ? obj.subscription : null,
      stripeCustomerId: typeof obj.customer === "string" ? obj.customer : sub.stripeCustomerId,
      cancelledAt: null,
    },
  });
  if (sub.subscriptionId !== obj.subscription) {
    void notify(await providerUserIds(providerId), "system", `Plano ${plan.name} ativado`, "Obrigado! Os recursos do seu plano já estão liberados.", "/provider/plan");
  }
}

/** Renovação, falha de pagamento ou cancelamento vindos do Stripe. */
async function onSubscriptionChange(type: string, obj: any) {
  const stripeSubId: string | undefined = type === "invoice.payment_failed" ? obj.subscription : obj.id;
  if (!stripeSubId) return;
  const sub = await prisma.subscription.findFirst({ where: { subscriptionId: stripeSubId } });
  if (!sub) return;
  if (type === "customer.subscription.deleted" || obj.status === "canceled") {
    await downgradeToFree(sub.providerId, "cancelled");
    return;
  }
  if (type === "invoice.payment_failed") {
    await prisma.subscription.update({ where: { id: sub.id }, data: { status: "SUSPENDED" } });
    void notify(await providerUserIds(sub.providerId), "system", "Não conseguimos cobrar sua assinatura", "Atualize a forma de pagamento em “Meu plano › Gerenciar assinatura” para não perder os recursos do plano.", "/provider/plan");
    return;
  }
  // updated: acompanha renovação e pagamento regularizado
  const periodEnd = typeof obj.current_period_end === "number" ? new Date(obj.current_period_end * 1000) : sub.nextBillingDate;
  await prisma.subscription.update({
    where: { id: sub.id },
    data: {
      nextBillingDate: periodEnd,
      status: obj.status === "active" || obj.status === "trialing" ? "ACTIVE" : obj.status === "past_due" || obj.status === "unpaid" ? "SUSPENDED" : sub.status,
      cancelledAt: obj.cancel_at_period_end ? sub.cancelledAt ?? new Date() : null,
    },
  });
}

/** Mensalidade paga: gera a comissão do vendedor parceiro (idempotente pelo id da fatura). */
async function onInvoicePaid(obj: any) {
  const paid = typeof obj.amount_paid === "number" ? obj.amount_paid / 100 : 0;
  if (paid <= 0 || typeof obj.id !== "string") return;
  let providerId: string | undefined = obj.subscription_details?.metadata?.providerId;
  if (!providerId && typeof obj.subscription === "string") {
    providerId = (await prisma.subscription.findFirst({ where: { subscriptionId: obj.subscription }, select: { providerId: true } }))?.providerId;
  }
  if (providerId) await recordSubscriptionPayment(providerId, paid, obj.id, "Mensalidade (Stripe)");
}
