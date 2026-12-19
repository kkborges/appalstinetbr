import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api-auth";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { getIntegration, getSmtp } from "@/lib/integrations";
import { sendMail, verifySmtp } from "@/lib/mailer";
import { getStripeConfig, stripeCall } from "@/lib/stripe";

async function timedFetch(url: string, init: RequestInit) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10_000);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

// Testa a configuração SALVA de um serviço e devolve { ok, message }.
export async function POST(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const rl = rateLimit(`integ-test:${guard.session.user.id}`, 20, 60 * 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter, "Muitos testes seguidos. Aguarde um pouco.");
  const { key } = await params;

  try {
    if (key === "smtp") {
      const s = await getSmtp();
      if (!s) return NextResponse.json({ ok: false, message: "Preencha e salve o servidor SMTP primeiro." });
      await verifySmtp(s);
      const to = guard.session.user.email;
      if (!to) return NextResponse.json({ ok: true, message: "Conexão e login no servidor SMTP funcionaram." });
      const sent = await sendMail(to, "Teste de e-mail do marketplace", "Se você recebeu esta mensagem, o envio de e-mails está funcionando.");
      return NextResponse.json({ ok: sent, message: sent ? `Conexão OK. E-mail de teste enviado para ${to}.` : "Conectou, mas o envio do e-mail de teste falhou. Confira o e-mail do remetente." });
    }

    if (key === "payment") {
      const d = await getIntegration("payment");
      if (d.config.provider !== "stripe") return NextResponse.json({ ok: true, message: "Nenhum gateway selecionado: o pagamento continua direto com o fornecedor." });
      const cfg = await getStripeConfig();
      if (!cfg) return NextResponse.json({ ok: false, message: "Salve a chave secreta do Stripe primeiro." });
      const bal = await stripeCall<{ livemode?: boolean }>(cfg, "GET", "/v1/balance");
      const live = bal.livemode === true;
      if ((cfg.mode === "production") !== live) return NextResponse.json({ ok: false, message: `A chave é de ${live ? "produção" : "teste"}, mas o ambiente salvo é ${cfg.mode === "production" ? "Produção" : "Teste"}. Ajuste e salve de novo.` });
      const hook = cfg.webhookSecret ? "" : " Atenção: falta o segredo do webhook; sem ele os pagamentos não são confirmados automaticamente.";
      return NextResponse.json({ ok: !!cfg.webhookSecret, message: `Chave aceita pelo Stripe (${live ? "produção" : "teste"}).${hook}` });
    }

    if (key === "oauth") {
      const d = await getIntegration("oauth");
      const g = !!(d.config.googleClientId && d.secrets.googleClientSecret);
      const f = !!(d.config.facebookClientId && d.secrets.facebookClientSecret);
      const partial = (!!d.config.googleClientId !== !!d.secrets.googleClientSecret) || (!!d.config.facebookClientId !== !!d.secrets.facebookClientSecret);
      if (partial) return NextResponse.json({ ok: false, message: "Há uma rede com só o ID ou só o segredo preenchido. Complete os dois." });
      if (!g && !f) return NextResponse.json({ ok: false, message: "Nenhuma rede configurada." });
      return NextResponse.json({ ok: true, message: `Ativo na tela de login: ${[g && "Google", f && "Facebook"].filter(Boolean).join(" e ")}. A autorização em si só pode ser confirmada entrando de verdade com a conta.` });
    }

    if (key === "storage") {
      const d = await getIntegration("storage");
      if (!d.config.cloudName) return NextResponse.json({ ok: false, message: "Informe o Cloud name." });
      if (!d.config.uploadPreset) return NextResponse.json({ ok: false, message: "Informe o upload preset (precisa ser do tipo unsigned no Cloudinary)." });
      return NextResponse.json({ ok: true, message: "Campos preenchidos. A validação real acontece no primeiro envio de imagem." });
    }
    return NextResponse.json({ error: "Serviço desconhecido" }, { status: 404 });
  } catch (e) {
    const msg = (e as Error).name === "AbortError" ? "Tempo esgotado ao conectar." : (e as Error).message;
    return NextResponse.json({ ok: false, message: `Falhou: ${msg}` });
  }
}
