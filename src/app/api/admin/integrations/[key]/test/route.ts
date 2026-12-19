import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api-auth";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { getIntegration, getSmtp } from "@/lib/integrations";
import { sendMail, verifySmtp } from "@/lib/mailer";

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
      const provider = d.config.provider as string;
      const token = d.secrets.accessToken;
      if (!provider || provider === "none") return NextResponse.json({ ok: true, message: "Nenhum gateway selecionado: o pagamento continua direto com o fornecedor." });
      if (!token) return NextResponse.json({ ok: false, message: "Informe e salve a chave secreta / Access Token." });
      const res =
        provider === "mercadopago"
          ? await timedFetch("https://api.mercadopago.com/users/me", { headers: { Authorization: `Bearer ${token}` } })
          : await timedFetch("https://api.stripe.com/v1/balance", { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) return NextResponse.json({ ok: true, message: "Credencial aceita pelo provedor." });
      return NextResponse.json({ ok: false, message: res.status === 401 || res.status === 403 ? "O provedor recusou a credencial (chave inválida ou sem permissão)." : `O provedor respondeu com erro ${res.status}.` });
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
