import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { normalizePrefs } from "@/lib/notify";

export async function GET() {
  const guard = await requireRole("CLIENT", "PROVIDER", "ADMIN", "FISCAL", "SELLER");
  if (guard.error) return guard.error;
  const u = await prisma.user.findUnique({ where: { id: guard.session.user.id }, select: { notificationPrefs: true } });
  return NextResponse.json({ prefs: normalizePrefs(u?.notificationPrefs) }, { headers: { "Cache-Control": "no-store" } });
}

const schema = z.object({ orders: z.boolean(), reviews: z.boolean(), system: z.boolean(), email: z.boolean().default(true), push: z.boolean().default(true) });

export async function PUT(request: Request) {
  const guard = await requireRole("CLIENT", "PROVIDER", "ADMIN", "FISCAL", "SELLER");
  if (guard.error) return guard.error;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  await prisma.user.update({ where: { id: guard.session.user.id }, data: { notificationPrefs: parsed.data } });
  return NextResponse.json({ prefs: parsed.data });
}
