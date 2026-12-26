// src/app/api/account/addresses/[id]/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { ACCOUNT_ROLES } from "@/lib/account";
import { addressInputSchema, addressSelect } from "@/lib/address";

type Ctx = { params: Promise<{ id: string }> };

/** Edita um endereço do próprio cliente. isDefault: true o torna o padrão. */
export async function PUT(request: Request, { params }: Ctx) {
  const guard = await requireRole(...ACCOUNT_ROLES);
  if (guard.error) return guard.error;
  const userId = guard.session.user.id;
  const { id } = await params;

  const rl = rateLimit(`address:${userId}`, 30, 15 * 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);

  const parsed = addressInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  const { isDefault, ...data } = parsed.data;

  const address = await prisma.$transaction(async (tx) => {
    const own = await tx.address.findFirst({ where: { id, userId }, select: { id: true, isDefault: true } });
    if (!own) return null;
    if (isDefault && !own.isDefault) await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    // Desmarcar o padrão não é permitido por aqui: o cliente escolhe outro endereço como padrão
    return tx.address.update({
      where: { id },
      data: { ...data, complement: data.complement ?? null, label: data.label ?? null, isDefault: own.isDefault || isDefault === true },
      select: addressSelect,
    });
  });
  if (!address) return NextResponse.json({ error: "Endereço não encontrado" }, { status: 404 });
  return NextResponse.json({ address });
}

/** Apaga um endereço. Se era o padrão, o mais recente passa a ser o padrão. Pedidos antigos não mudam. */
export async function DELETE(_request: Request, { params }: Ctx) {
  const guard = await requireRole(...ACCOUNT_ROLES);
  if (guard.error) return guard.error;
  const userId = guard.session.user.id;
  const { id } = await params;

  const ok = await prisma.$transaction(async (tx) => {
    const own = await tx.address.findFirst({ where: { id, userId }, select: { isDefault: true } });
    if (!own) return false;
    await tx.address.delete({ where: { id } });
    if (own.isDefault) {
      const next = await tx.address.findFirst({ where: { userId }, orderBy: { createdAt: "desc" }, select: { id: true } });
      if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
    }
    return true;
  });
  if (!ok) return NextResponse.json({ error: "Endereço não encontrado" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
