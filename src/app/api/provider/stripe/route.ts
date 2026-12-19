import { getPlanState, commissionPercentFor } from "@/lib/plans";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireProvider } from "@/lib/api-auth";
import { getStripeConfig, stripeCall, StripeError } from "@/lib/stripe";

type Acct = { id: string; charges_enabled?: boolean; payouts_enabled?: boolean; details_submitted?: boolean };
const state = (a: Acct | null) =>
  !a ? "none" : a.charges_enabled ? "active" : "pending";

// Situação da conta Stripe do fornecedor (consulta o Stripe e atualiza o cadastro local).
export async function GET() {
  const ctx = await requireProvider("read");
  if (ctx.error) return ctx.error;
  const cfg = await getStripeConfig();
  const p = await prisma.provider.findUnique({ where: { id: ctx.provider.id }, select: { stripeAccountId: true, stripeOnboarded: true } });
  const base = { available: !!cfg, feePercent: cfg ? commissionPercentFor((await getPlanState(ctx.provider.id)).plan, cfg.feePercent) : 0, mode: cfg?.mode ?? null };
  if (!cfg || !p?.stripeAccountId) return NextResponse.json({ ...base, status: "none" }, { headers: { "Cache-Control": "no-store" } });
  try {
    const a = await stripeCall<Acct>(cfg, "GET", `/v1/accounts/${encodeURIComponent(p.stripeAccountId)}`);
    const onboarded = !!a.charges_enabled;
    if (onboarded !== p.stripeOnboarded) {
      await prisma.provider.update({ where: { id: ctx.provider.id }, data: { stripeOnboarded: onboarded } });
      if (!onboarded) {
        // conta perdeu a habilitação: tira "online" das formas aceitas
        const cur = await prisma.provider.findUnique({ where: { id: ctx.provider.id }, select: { acceptedPayments: true } });
        const rest = (cur?.acceptedPayments ?? []).filter((m) => m !== "ONLINE");
        if (rest.length) await prisma.provider.update({ where: { id: ctx.provider.id }, data: { acceptedPayments: rest } });
      }
    }
    return NextResponse.json({ ...base, status: state(a), payoutsEnabled: !!a.payouts_enabled, detailsSubmitted: !!a.details_submitted }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ ...base, status: p.stripeOnboarded ? "active" : "pending", warning: (e as Error).message });
  }
}

// { action: "connect" } cria a conta (se preciso) e devolve o link de cadastro; { action: "dashboard" } devolve o link do painel do Stripe.
export async function POST(request: Request) {
  const ctx = await requireProvider("owner");
  if (ctx.error) return ctx.error;
  const cfg = await getStripeConfig();
  if (!cfg) return NextResponse.json({ error: "O pagamento online ainda não foi habilitado pelo administrador." }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const base = (process.env.NEXTAUTH_URL || "").replace(/\/$/, "");
  if (!base) return NextResponse.json({ error: "Servidor sem endereço público configurado." }, { status: 500 });

  try {
    let p = await prisma.provider.findUnique({ where: { id: ctx.provider.id }, select: { stripeAccountId: true } });
    if (body.action === "dashboard") {
      if (!p?.stripeAccountId) return NextResponse.json({ error: "Conecte sua conta Stripe primeiro." }, { status: 409 });
      const l = await stripeCall<{ url: string }>(cfg, "POST", `/v1/accounts/${encodeURIComponent(p.stripeAccountId)}/login_links`, {});
      return NextResponse.json({ url: l.url });
    }
    if (!p?.stripeAccountId) {
      // Conta Express brasileira. Dados do negócio são preenchidos pelo próprio fornecedor no Stripe.
      const a = await stripeCall<{ id: string }>(
        cfg, "POST", "/v1/accounts",
        { type: "express", country: "BR", "capabilities[card_payments][requested]": "true", "capabilities[transfers][requested]": "true", "metadata[providerId]": ctx.provider.id },
        `acct-${ctx.provider.id}`
      );
      // evita corrida: só grava se ainda não houver conta
      const r = await prisma.provider.updateMany({ where: { id: ctx.provider.id, stripeAccountId: null }, data: { stripeAccountId: a.id } });
      p = await prisma.provider.findUnique({ where: { id: ctx.provider.id }, select: { stripeAccountId: true } });
      if (r.count === 0 && !p?.stripeAccountId) throw new StripeError("Não foi possível salvar a conta.");
    }
    const link = await stripeCall<{ url: string }>(cfg, "POST", "/v1/account_links", {
      account: p!.stripeAccountId!,
      type: "account_onboarding",
      refresh_url: `${base}/provider/settings?stripe=refresh`,
      return_url: `${base}/provider/settings?stripe=return`,
    });
    return NextResponse.json({ url: link.url });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: e instanceof StripeError ? e.status : 500 });
  }
}
