import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import type { Session } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type Guard =
  | { session: Session; error?: undefined }
  | { error: NextResponse; session?: undefined };

/** Exige sessão válida com um dos papéis informados. */
export async function requireRole(...roles: string[]): Promise<Guard> {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return { error: NextResponse.json({ error: "Não autenticado" }, { status: 401 }) };
  }
  if (!roles.includes(session.user.role)) {
    return { error: NextResponse.json({ error: "Acesso negado" }, { status: 403 }) };
  }
  return { session };
}

export type MemberRole = "OWNER" | "OPERATOR" | "VIEWER";

/** Fornecedor do usuário: como dono (Provider.userId) ou como membro da equipe (ProviderUser). */
export async function getProviderContext(userId: string) {
  const owned = await prisma.provider.findUnique({ where: { userId } });
  if (owned) return { provider: owned, memberRole: "OWNER" as MemberRole };

  const membership = await prisma.providerUser.findFirst({
    where: { userId },
    include: { provider: true },
  });
  if (membership) {
    return { provider: membership.provider, memberRole: membership.role as MemberRole };
  }
  return null;
}

export async function findProviderForUser(userId: string) {
  return (await getProviderContext(userId))?.provider ?? null;
}

/** Garante contexto de fornecedor e, opcionalmente, permissão de escrita/gestão. */
export async function requireProvider(level: "read" | "write" | "owner" = "read") {
  const guard = await requireRole("PROVIDER");
  if (guard.error) return { error: guard.error } as const;

  const ctx = await getProviderContext(guard.session.user.id);
  if (!ctx) {
    return { error: NextResponse.json({ error: "Fornecedor não encontrado" }, { status: 404 }) } as const;
  }
  if (level === "write" && ctx.memberRole === "VIEWER") {
    return { error: NextResponse.json({ error: "Seu perfil é somente leitura" }, { status: 403 }) } as const;
  }
  if (level === "owner" && ctx.memberRole !== "OWNER") {
    return { error: NextResponse.json({ error: "Apenas o proprietário pode fazer isso" }, { status: 403 }) } as const;
  }
  return { session: guard.session, provider: ctx.provider, memberRole: ctx.memberRole } as const;
}

export function isUniqueViolation(error: unknown) {
  return (error as { code?: string })?.code === "P2002";
}
export function isNotFound(error: unknown) {
  return (error as { code?: string })?.code === "P2025";
}
