import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";

const noStore = { "Cache-Control": "no-store" };

// Lista os avisos do usuário logado (mais recentes primeiro) e a contagem de não lidos
export async function GET() {
  const guard = await requireRole("CLIENT", "PROVIDER", "ADMIN", "FISCAL", "SELLER");
  if (guard.error) return guard.error;
  const userId = guard.session.user.id;
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.notification.count({ where: { userId, isRead: false } }),
  ]);
  return NextResponse.json(
    {
      unread,
      notifications: items.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        isRead: n.isRead,
        createdAt: n.createdAt,
        link: (n.data as { link?: string } | null)?.link ?? null,
      })),
    },
    { headers: noStore }
  );
}

const patchSchema = z.object({ ids: z.array(z.string()).max(100).optional(), all: z.boolean().optional() });

// Marca como lidos: { all: true } ou { ids: [...] } — só os do próprio usuário
export async function PATCH(request: Request) {
  const guard = await requireRole("CLIENT", "PROVIDER", "ADMIN", "FISCAL", "SELLER");
  if (guard.error) return guard.error;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (!parsed.data.all && !parsed.data.ids?.length)) {
    return NextResponse.json({ error: "Informe ids ou all" }, { status: 400 });
  }
  const userId = guard.session.user.id;
  const r = await prisma.notification.updateMany({
    where: { userId, isRead: false, ...(parsed.data.all ? {} : { id: { in: parsed.data.ids } }) },
    data: { isRead: true, readAt: new Date() },
  });
  return NextResponse.json({ updated: r.count });
}
