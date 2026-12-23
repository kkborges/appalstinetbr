import { NextResponse } from "next/server";
import { requireRole } from "@/lib/api-auth";
import { getIntegration } from "@/lib/integrations";
import { INTEGRATION_KEYS, SECRET_NAMES } from "@/lib/integrations-meta";

// Lista as integrações. Segredos NUNCA são devolvidos: só se já foram definidos (true/false).
export async function GET() {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const out: Record<string, unknown> = {};
  for (const key of INTEGRATION_KEYS) {
    const d = await getIntegration(key);
    out[key] = {
      config: d.config,
      secretsSet: Object.fromEntries(SECRET_NAMES[key].map((n) => [n, !!d.secrets[n]])),
      updatedAt: d.updatedAt,
    };
  }
  return NextResponse.json({ integrations: out }, { headers: { "Cache-Control": "no-store" } });
}
