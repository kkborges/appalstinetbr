// src/app/api/account/addresses/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { ACCOUNT_ROLES } from "@/lib/account";
import { addressInputSchema, addressSelect, MAX_ADDRESSES, sameAddress } from "@/lib/address";

const order = [{ isDefault: "desc" as const }, { createdAt: "desc" as const }];

/** Endereços salvos do cliente (o padrão vem primeiro). */
export async function GET() {
  const guard = await requireRole(...ACCOUNT_ROLES);
  if (guard.error) return guard.error;
  const addresses = await prisma.address.findMany({ where: { userId: guard.session.user.id }, select: addressSelect, orderBy: order });
  return NextResponse.json({ addresses }, { headers: { "Cache-Control": "no-store" } });
}

/** Salva um endereço novo. O primeiro vira padrão; um igual a outro já salvo não é duplicado. */
export async function POST(request: Request) {
  const guard = await requireRole(...ACCOUNT_ROLES);
  if (guard.error) return guard.error;
  const userId = guard.session.user.id;

  const rl = rateLimit(`address:${userId}`, 30, 15 * 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);

  const parsed = addressInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  const { isDefault, ...data } = parsed.data;

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.address.findMany({ where: { userId }, select: addressSelect });
    const dup = existing.find((a) => sameAddress(a, { ...data, complement: data.complement ?? null }));
    if (dup) return { address: dup, created: false as const };
    if (existing.length >= MAX_ADDRESSES) return { error: `Você pode salvar até ${MAX_ADDRESSES} endereços. Apague um para incluir outro.` };

    const makeDefault = isDefault === true || existing.length === 0;
    if (makeDefault) await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    const address = await tx.address.create({ data: { ...data, userId, isDefault: makeDefault }, select: addressSelect });
    return { address, created: true as const };
  });

  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 409 });
  return NextResponse.json({ address: result.address, created: result.created }, { status: result.created ? 201 : 200 });
}
