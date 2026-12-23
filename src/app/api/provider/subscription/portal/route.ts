import { NextResponse } from "next/server";
import { requireProvider } from "@/lib/api-auth";
import { getPlanState } from "@/lib/plans";
import { getStripeConfig, stripeCall, StripeError } from "@/lib/stripe";

// Portal do Stripe: trocar cartão, ver faturas, mudar de plano ou cancelar.
export async function POST() {
  const ctx = await requireProvider("owner");
  if (ctx.error) return ctx.error;
  const cfg = await getStripeConfig();
  const state = await getPlanState(ctx.provider.id);
  if (!cfg || !state.subscription.stripeCustomerId) return NextResponse.json({ error: "Nenhuma assinatura para gerenciar." }, { status: 409 });
  const base = (process.env.NEXTAUTH_URL || "").replace(/\/$/, "");
  try {
    const s = await stripeCall<{ url: string }>(cfg, "POST", "/v1/billing_portal/sessions", { customer: state.subscription.stripeCustomerId, return_url: `${base}/provider/plan` });
    return NextResponse.json({ url: s.url });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: e instanceof StripeError ? e.status : 500 });
  }
}
