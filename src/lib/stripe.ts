import { createHmac, timingSafeEqual } from "node:crypto";
import { getIntegration } from "@/lib/integrations";

/** Integração mínima com a API do Stripe via fetch (sem SDK). STRIPE_API_BASE existe só para testes locais. */
const BASE = () => process.env.STRIPE_API_BASE || "https://api.stripe.com";

export interface StripeConfig {
  secretKey: string;
  webhookSecret: string;
  mode: "sandbox" | "production";
  feePercent: number;
}

/** Config do Stripe quando o admin escolheu Stripe e salvou a chave secreta; senão null (pagamento online desligado). */
export async function getStripeConfig(): Promise<StripeConfig | null> {
  const d = await getIntegration("payment");
  if (d.config.provider !== "stripe" || !d.secrets.accessToken) return null;
  return {
    secretKey: d.secrets.accessToken,
    webhookSecret: d.secrets.webhookSecret || "",
    mode: d.config.mode === "production" ? "production" : "sandbox",
    feePercent: Math.min(50, Math.max(0, Number(d.config.feePercent) || 0)),
  };
}

export async function onlinePaymentsEnabled(): Promise<boolean> {
  return !!(await getStripeConfig());
}

export class StripeError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

/** Chamada à API do Stripe (form-urlencoded). Lança StripeError com mensagem segura para exibir. */
export async function stripeCall<T = any>(
  cfg: StripeConfig,
  method: "GET" | "POST",
  path: string,
  form?: Record<string, string>,
  idempotencyKey?: string
): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(`${BASE()}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${cfg.secretKey}`,
        ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body: form ? new URLSearchParams(form).toString() : undefined,
      signal: ctrl.signal,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error("Stripe error", res.status, json?.error?.type, json?.error?.code);
      throw new StripeError(res.status === 401 ? "O Stripe recusou a chave configurada." : "O Stripe não conseguiu processar a solicitação.");
    }
    return json as T;
  } catch (e) {
    if (e instanceof StripeError) throw e;
    throw new StripeError((e as Error).name === "AbortError" ? "O Stripe demorou para responder." : "Não foi possível falar com o Stripe.");
  } finally {
    clearTimeout(timer);
  }
}

/** Confere o cabeçalho Stripe-Signature (t=…,v1=…) contra o corpo CRU, com tolerância de 5 minutos. */
export function verifyStripeSignature(rawBody: string, header: string | null, secret: string, toleranceSec = 300): boolean {
  if (!header || !secret) return false;
  const parts = header.split(",").map((p) => p.trim().split("="));
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || sigs.length === 0 || !/^\d+$/.test(t)) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > toleranceSec) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest();
  return sigs.some((s) => {
    try {
      const b = Buffer.from(s, "hex");
      return b.length === expected.length && timingSafeEqual(b, expected);
    } catch {
      return false;
    }
  });
}

/** Comissão em centavos (arredondada), nunca maior que o total. */
export function feeCents(totalCents: number, percent: number): number {
  return Math.min(totalCents, Math.max(0, Math.round((totalCents * percent) / 100)));
}
