import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireProvider } from "@/lib/api-auth";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { getPlanState } from "@/lib/plans";
import { getStripeConfig, stripeCall, StripeError } from "@/lib/stripe";

const schema = z.object({ planSlug: z.string().min(1).max(40) });

// Assinar/mudar de plano: cria uma sessão do Stripe Checkout (modo assinatura) na conta da plataforma.
export async function POST(request: Request) {
  const ctx = await requireProvider("owner");
  if (ctx.error) return ctx.error;
  const rl = rateLimit(`sub-checkout:${ctx.provider.id}`, 10, 60 * 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Plano inválido" }, { status: 400 });
  const plan = await prisma.plan.findFirst({ where: { slug: parsed.data.planSlug, isActive: true } });
  if (!plan || Number(plan.price) <= 0) return NextResponse.json({ error: "Plano indisponível para assinatura" }, { status: 400 });
  const cfg = await getStripeConfig();
  if (!cfg) return NextResponse.json({ error: "A cobrança online ainda não foi habilitada. Fale com a plataforma para contratar." }, { status: 503 });
  const base = (process.env.NEXTAUTH_URL || "").replace(/\/$/, "");
  const state = await getPlanState(ctx.provider.id);
  if (state.subscription.subscriptionId && state.plan.id === plan.id && state.status === "ACTIVE")
    return NextResponse.json({ error: "Você já está neste plano." }, { status: 409 });
  if (state.subscription.subscriptionId)
    return NextResponse.json({ error: "Você já tem uma assinatura. Para trocar de plano, cancele em “Gerenciar assinatura” (vale até o fim do período pago) e assine o novo plano depois." }, { status: 409 });

  const form: Record<string, string> = {
    mode: "subscription",
    client_reference_id: ctx.provider.id,
    "metadata[kind]": "subscription",
    "metadata[providerId]": ctx.provider.id,
    "metadata[planSlug]": plan.slug,
    "subscription_data[metadata][providerId]": ctx.provider.id,
    "subscription_data[metadata][planSlug]": plan.slug,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "brl",
    "line_items[0][price_data][unit_amount]": String(Math.round(Number(plan.price) * 100)),
    "line_items[0][price_data][recurring][interval]": plan.billingCycle === "YEARLY" ? "year" : "month",
    "line_items[0][price_data][product_data][name]": `Plano ${plan.name}`,
    success_url: `${base}/provider/plan?checkout=success`,
    cancel_url: `${base}/provider/plan?checkout=cancel`,
  };
  if (state.subscription.stripeCustomerId) form.customer = state.subscription.stripeCustomerId;
  try {
    const cs = await stripeCall<{ url: string }>(cfg, "POST", "/v1/checkout/sessions", form);
    return NextResponse.json({ url: cs.url });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: e instanceof StripeError ? e.status : 500 });
  }
}
