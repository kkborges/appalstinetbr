// src/app/api/account/route.ts
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { deleteLocalImage, localNameFromUrl } from "@/lib/local-storage";
import { ACCOUNT_ROLES, DELETE_CONFIRM_WORD, OPEN_ORDER_STATUSES } from "@/lib/account";

const schema = z.object({
  confirm: z.string(),
  password: z.string().optional(),
});

/**
 * Excluir a conta do cliente (LGPD, art. 18, VI).
 * Os pedidos continuam existindo para o fornecedor e para a parte fiscal, mas sem dados pessoais:
 * a conta é anonimizada (nome, e-mail, telefone, CPF, foto, senha e endereço de entrega removidos)
 * e o que é só do cliente (endereços, avisos, logins sociais, aparelhos) é apagado.
 */
export async function DELETE(request: Request) {
  const guard = await requireRole(...ACCOUNT_ROLES);
  if (guard.error) return guard.error;
  const userId = guard.session.user.id;

  const rl = rateLimit(`delete-account:${userId}`, 5, 15 * 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || parsed.data.confirm.trim().toUpperCase() !== DELETE_CONFIRM_WORD) {
    return NextResponse.json({ error: `Digite ${DELETE_CONFIRM_WORD} para confirmar` }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { password: true, image: true } });
  if (!user) return NextResponse.json({ error: "Conta não encontrada" }, { status: 404 });
  if (user.password && !(await bcrypt.compare(parsed.data.password ?? "", user.password))) {
    return NextResponse.json({ error: "Senha incorreta" }, { status: 400 });
  }

  const open = await prisma.order.count({
    where: {
      clientId: userId,
      OR: [{ status: { in: [...OPEN_ORDER_STATUSES] } }, { paymentStatus: "PROCESSING" }],
    },
  });
  if (open > 0) {
    return NextResponse.json(
      { error: `Você tem ${open} pedido(s) em andamento. Aguarde a entrega ou o cancelamento para excluir a conta.` },
      { status: 409 }
    );
  }

  await prisma.$transaction(async (tx) => {
    // Pedidos: mantém número, itens e valores; tira endereço e observações (dado pessoal)
    const orders = await tx.order.findMany({ where: { clientId: userId }, select: { id: true, deliveryAddress: true } });
    for (const o of orders) {
      const a = (o.deliveryAddress ?? {}) as { city?: string; state?: string };
      await tx.order.update({
        where: { id: o.id },
        data: {
          clientNotes: null,
          deliveryAddress: { street: "Removido a pedido do cliente", number: "-", neighborhood: "-", city: a.city ?? "-", state: a.state ?? "-", zipCode: "-" },
        },
      });
    }
    await tx.interaction.updateMany({ where: { clientId: userId }, data: { clientId: null } });
    await tx.address.deleteMany({ where: { userId } });
    await tx.notification.deleteMany({ where: { userId } });
    await tx.pushSubscription.deleteMany({ where: { userId } });
    await tx.passwordReset.deleteMany({ where: { userId } });
    await tx.session.deleteMany({ where: { userId } });
    await tx.account.deleteMany({ where: { userId } });
    await tx.user.update({
      where: { id: userId },
      data: {
        name: "Conta excluída",
        email: `excluida-${userId}@conta-excluida.invalid`,
        emailVerified: null,
        phone: null,
        document: null,
        image: null,
        password: null,
        latitude: null,
        longitude: null,
        notificationPrefs: { orders: false, reviews: false, system: false, email: false, push: false },
        isActive: false, // a sessão atual deixa de valer na próxima leitura (callback jwt em src/lib/auth.ts)
      },
    });
  });

  const name = localNameFromUrl(user.image);
  if (name) await deleteLocalImage(name);

  return NextResponse.json({ message: "Conta excluída" });
}
