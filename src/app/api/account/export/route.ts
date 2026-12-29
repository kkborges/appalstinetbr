// src/app/api/account/export/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { ACCOUNT_ROLES } from "@/lib/account";

/**
 * "Baixar meus dados" (LGPD, art. 18): um arquivo JSON com tudo o que o marketplace guarda sobre o cliente.
 * Não inclui senha (nem o hash), tokens de login ou dados de outros usuários.
 */
export async function GET() {
  const guard = await requireRole(...ACCOUNT_ROLES);
  if (guard.error) return guard.error;
  const userId = guard.session.user.id;

  const rl = rateLimit(`export:${userId}`, 5, 60 * 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      name: true,
      email: true,
      phone: true,
      document: true,
      image: true,
      notificationPrefs: true,
      createdAt: true,
      updatedAt: true,
      accounts: { select: { provider: true } },
      addresses: { select: { label: true, street: true, number: true, complement: true, neighborhood: true, city: true, state: true, zipCode: true, isDefault: true, createdAt: true } },
      orders: {
        orderBy: { createdAt: "desc" },
        select: {
          orderNumber: true,
          createdAt: true,
          status: true,
          paymentMethod: true,
          paymentStatus: true,
          totalAmount: true,
          deliveryAddress: true,
          clientNotes: true,
          deliveredAt: true,
          provider: { select: { tradeName: true, legalName: true } },
          items: { select: { quantity: true, unitPrice: true, subtotal: true, product: { select: { name: true } } } },
        },
      },
      reviews: { select: { rating: true, comment: true, createdAt: true, provider: { select: { tradeName: true, legalName: true } } } },
      notifications: { orderBy: { createdAt: "desc" }, take: 500, select: { title: true, body: true, createdAt: true, isRead: true } },
      pushSubscriptions: { select: { userAgent: true, createdAt: true } },
      _count: { select: { interactions: true } },
    },
  });
  if (!user) return NextResponse.json({ error: "Conta não encontrada" }, { status: 404 });

  const { accounts, _count, ...rest } = user;
  const payload = {
    geradoEm: new Date().toISOString(),
    observacao: "Dados guardados pelo marketplace sobre a sua conta. Pagamentos online ficam com o Stripe, que tem a própria política de dados.",
    ...rest,
    loginsSociais: accounts.map((a) => a.provider),
    visitasRegistradas: _count.interactions,
  };
  const day = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="meus-dados-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
