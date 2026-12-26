// src/app/api/account/security/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { ACCOUNT_ROLES } from "@/lib/account";
import { getIntegration } from "@/lib/integrations";

/** Logins sociais ligados no app (mesma regra de getAuthOptions em src/lib/auth.ts). */
async function availableProviders(): Promise<string[]> {
  const d = await getIntegration("oauth").catch(() => null);
  const list: string[] = [];
  if (((d?.config.googleClientId as string) || process.env.GOOGLE_CLIENT_ID) && (d?.secrets.googleClientSecret || process.env.GOOGLE_CLIENT_SECRET)) list.push("google");
  if (((d?.config.facebookClientId as string) || process.env.FACEBOOK_CLIENT_ID) && (d?.secrets.facebookClientSecret || process.env.FACEBOOK_CLIENT_SECRET)) list.push("facebook");
  return list;
}

/** Resumo para a aba "Segurança": se a conta tem senha e quais logins sociais estão ligados. Nada de segredo sai daqui. */
export async function GET() {
  const guard = await requireRole(...ACCOUNT_ROLES);
  if (guard.error) return guard.error;
  const user = await prisma.user.findUnique({
    where: { id: guard.session.user.id },
    select: { email: true, password: true, accounts: { select: { provider: true } } },
  });
  if (!user) return NextResponse.json({ error: "Conta não encontrada" }, { status: 404 });
  const providers = [...new Set(user.accounts.map((a) => a.provider))].filter((p) => p !== "credentials");
  return NextResponse.json(
    { security: { email: user.email, hasPassword: !!user.password, linkedProviders: providers, availableProviders: await availableProviders() } },
    { headers: { "Cache-Control": "no-store" } }
  );
}
