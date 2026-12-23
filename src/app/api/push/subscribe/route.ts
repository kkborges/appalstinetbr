import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";

const subSchema = z.object({
  endpoint: z.string().url().max(1000).refine((u) => u.startsWith("https://"), "Endpoint inválido"),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(10).max(100) }),
});

// Registra este aparelho para receber push. Um endpoint pertence a um único usuário (quem entrou por último).
export async function POST(request: Request) {
  const guard = await requireRole("CLIENT", "PROVIDER", "ADMIN", "FISCAL", "SELLER");
  if (guard.error) return guard.error;
  const parsed = subSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Inscrição inválida" }, { status: 400 });
  const userId = guard.session.user.id;
  const count = await prisma.pushSubscription.count({ where: { userId } });
  const existing = await prisma.pushSubscription.findUnique({ where: { endpoint: parsed.data.endpoint } });
  if (!existing && count >= 10) return NextResponse.json({ error: "Limite de aparelhos atingido. Desative em outro aparelho." }, { status: 409 });
  await prisma.pushSubscription.upsert({
    where: { endpoint: parsed.data.endpoint },
    create: { userId, endpoint: parsed.data.endpoint, p256dh: parsed.data.keys.p256dh, auth: parsed.data.keys.auth, userAgent: (request.headers.get("user-agent") || "").slice(0, 200) },
    update: { userId, p256dh: parsed.data.keys.p256dh, auth: parsed.data.keys.auth },
  });
  return NextResponse.json({ ok: true }, { status: 201 });
}

// Desativa este aparelho (só a inscrição do próprio usuário)
export async function DELETE(request: Request) {
  const guard = await requireRole("CLIENT", "PROVIDER", "ADMIN", "FISCAL", "SELLER");
  if (guard.error) return guard.error;
  const body = await request.json().catch(() => null);
  const endpoint = typeof body?.endpoint === "string" ? body.endpoint : "";
  const r = await prisma.pushSubscription.deleteMany({ where: { endpoint, userId: guard.session.user.id } });
  return NextResponse.json({ removed: r.count });
}
