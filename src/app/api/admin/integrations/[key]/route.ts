import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/api-auth";
import { saveIntegration } from "@/lib/integrations";
import { INTEGRATION_KEYS, SECRET_NAMES, type IntegrationKey } from "@/lib/integrations-meta";

const bodySchema = z.object({
  config: z.record(z.string(), z.unknown()).default({}),
  // texto novo = troca; "" = mantém; null = apaga
  secrets: z.record(z.string(), z.union([z.string().max(2000), z.null()])).default({}),
});

export async function PUT(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const { key } = await params;
  if (!(INTEGRATION_KEYS as readonly string[]).includes(key)) return NextResponse.json({ error: "Serviço desconhecido" }, { status: 404 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  const unknown = Object.keys(parsed.data.secrets).filter((n) => !SECRET_NAMES[key as IntegrationKey].includes(n));
  if (unknown.length) return NextResponse.json({ error: `Campo secreto desconhecido: ${unknown[0]}` }, { status: 400 });
  if (key === "payment") {
    const cfg = parsed.data.config as Record<string, unknown>;
    const tok = parsed.data.secrets.accessToken;
    const wh = parsed.data.secrets.webhookSecret;
    const mode = cfg.mode === "production" ? "production" : "sandbox";
    if (typeof tok === "string" && tok.trim()) {
      if (!/^(sk|rk)_(test|live)_[A-Za-z0-9]+$/.test(tok.trim())) return NextResponse.json({ error: "A chave secreta do Stripe deve começar com sk_test_, sk_live_, rk_test_ ou rk_live_." }, { status: 400 });
      if (mode === "production" && tok.includes("_test_")) return NextResponse.json({ error: "Ambiente Produção, mas a chave é de teste (sk_test_). Use a chave sk_live_ ou mude o ambiente para Teste." }, { status: 400 });
      if (mode === "sandbox" && tok.includes("_live_")) return NextResponse.json({ error: "Ambiente Teste, mas a chave é de produção (sk_live_). Por segurança, use uma chave de teste ou mude o ambiente." }, { status: 400 });
    }
    if (typeof wh === "string" && wh.trim() && !/^whsec_[A-Za-z0-9+/=_-]+$/.test(wh.trim())) return NextResponse.json({ error: "O segredo do webhook deve começar com whsec_." }, { status: 400 });
    const pk = typeof cfg.publicKey === "string" ? cfg.publicKey.trim() : "";
    if (pk && !/^pk_(test|live)_[A-Za-z0-9]+$/.test(pk)) return NextResponse.json({ error: "A chave publicável do Stripe deve começar com pk_test_ ou pk_live_." }, { status: 400 });
  }
  try {
    await saveIntegration(key as IntegrationKey, parsed.data.config, parsed.data.secrets, guard.session.user.id);
  } catch (e) {
    if (e instanceof z.ZodError) return NextResponse.json({ error: e.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
    throw e;
  }
  return NextResponse.json({ ok: true });
}
