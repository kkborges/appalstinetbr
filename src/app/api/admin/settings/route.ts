import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { getSettings, settingsSchema } from "@/lib/settings";

export async function GET() {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const rows = await prisma.systemSetting.findMany({ select: { updatedAt: true, updatedBy: true } });
  const last = rows.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
  return NextResponse.json({ settings: await getSettings(), updatedAt: last?.updatedAt ?? null });
}

// Atualização parcial: só chaves conhecidas, validadas
export async function PUT(request: Request) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;

  const parsed = settingsSchema.partial().strict().safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  const entries = Object.entries(parsed.data);
  if (entries.length === 0) return NextResponse.json({ error: "Nenhuma configuração informada" }, { status: 400 });

  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.systemSetting.upsert({
        where: { key },
        create: { key, value: value as never, updatedBy: guard.session.user.id },
        update: { value: value as never, updatedBy: guard.session.user.id },
      })
    )
  );
  return NextResponse.json({ settings: await getSettings() });
}
