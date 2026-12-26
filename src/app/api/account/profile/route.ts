// src/app/api/account/profile/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isUniqueViolation, requireRole } from "@/lib/api-auth";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { maskCpf } from "@/lib/br";
import { ACCOUNT_ROLES, profileUpdateSchema, type AccountProfile } from "@/lib/account";

const select = { name: true, email: true, phone: true, document: true, image: true, createdAt: true } as const;

function toProfile(u: { name: string; email: string; phone: string | null; document: string | null; image: string | null; createdAt: Date }): AccountProfile {
  return {
    name: u.name,
    email: u.email,
    phone: u.phone,
    document: u.document ? maskCpf(u.document) : null,
    documentLocked: !!u.document,
    image: u.image,
    createdAt: u.createdAt.toISOString(),
  };
}

/** Dados do próprio cliente para a aba "Meus dados". */
export async function GET() {
  const guard = await requireRole(...ACCOUNT_ROLES);
  if (guard.error) return guard.error;
  const user = await prisma.user.findUnique({ where: { id: guard.session.user.id }, select });
  if (!user) return NextResponse.json({ error: "Conta não encontrada" }, { status: 404 });
  return NextResponse.json({ profile: toProfile(user) }, { headers: { "Cache-Control": "no-store" } });
}

/** Atualiza nome, telefone e, se ainda não houver, o CPF. E-mail e foto não passam por aqui. */
export async function PUT(request: Request) {
  const guard = await requireRole(...ACCOUNT_ROLES);
  if (guard.error) return guard.error;
  const userId = guard.session.user.id;

  const rl = rateLimit(`profile:${userId}`, 20, 15 * 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);

  const parsed = profileUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  const { name, phone, document } = parsed.data;

  const current = await prisma.user.findUnique({ where: { id: userId }, select: { document: true } });
  if (!current) return NextResponse.json({ error: "Conta não encontrada" }, { status: 404 });

  // CPF: só pode ser informado uma vez. Depois de salvo, a troca é feita pelo suporte.
  let newDocument: string | undefined;
  if (document && document !== current.document) {
    if (current.document) {
      return NextResponse.json({ error: "Seu CPF já está salvo. Para alterá-lo, fale com o suporte." }, { status: 400 });
    }
    const taken = await prisma.user.findUnique({ where: { document }, select: { id: true } });
    if (taken) return NextResponse.json({ error: "Este CPF já está em outra conta" }, { status: 409 });
    newDocument = document;
  }

  try {
    const user = await prisma.user.update({
      where: { id: userId },
      data: { name, phone: phone ?? null, ...(newDocument ? { document: newDocument } : {}) },
      select,
    });
    return NextResponse.json({ profile: toProfile(user), message: "Dados atualizados" });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return NextResponse.json({ error: "Este CPF já está em outra conta" }, { status: 409 });
    }
    console.error("profile update error:", error);
    return NextResponse.json({ error: "Não foi possível salvar seus dados" }, { status: 500 });
  }
}
