import { NextResponse } from "next/server";

/**
 * Limite de requisições em memória (janela fixa).
 * Vale para UMA instância do app (é o caso do deploy em contêiner único). Com várias instâncias
 * seria preciso um armazenamento compartilhado (ex.: Redis).
 */
type Entry = { count: number; resetAt: number };
const store = new Map<string, Entry>();

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfter: number } {
  if (process.env.RATE_LIMIT === "off") return { ok: true, retryAfter: 0 };
  const now = Date.now();
  if (store.size > 5000) for (const [k, v] of store) if (v.resetAt <= now) store.delete(k);

  const entry = store.get(key);
  if (!entry || entry.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfter: 0 };
  }
  entry.count += 1;
  return entry.count > limit ? { ok: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) } : { ok: true, retryAfter: 0 };
}

export function resetRateLimit(key: string) {
  store.delete(key);
}

/**
 * IP do cliente atrás de UM proxy reverso confiável: usa a ÚLTIMA entrada de X-Forwarded-For
 * (a que o próprio proxy acrescenta). Valores enviados pelo cliente ficam antes e são ignorados.
 */
export function clientIp(headers: Headers | Record<string, string | string[] | undefined> | undefined): string {
  if (!headers) return "unknown";
  const get = (name: string) => {
    if (headers instanceof Headers) return headers.get(name) ?? undefined;
    const v = headers[name];
    return Array.isArray(v) ? v.join(",") : v;
  };
  const xff = get("x-forwarded-for");
  if (xff) return xff.split(",").map((s) => s.trim()).filter(Boolean).at(-1) ?? "unknown";
  return get("x-real-ip") ?? "unknown";
}

export function tooManyRequests(retryAfter: number, message = "Muitas tentativas. Aguarde um pouco e tente novamente.") {
  return NextResponse.json({ error: message }, { status: 429, headers: { "Retry-After": String(retryAfter) } });
}
