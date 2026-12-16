import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({ type: z.enum(["VIEW", "CALL", "WHATSAPP", "WEBSITE"]) });

// Registra visualização/contato com o fornecedor (público; usa a sessão se houver)
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Tipo inválido" }, { status: 400 });

  const provider = await prisma.provider.findFirst({ where: { id, user: { isActive: true } }, select: { id: true } });
  if (!provider) return NextResponse.json({ error: "Fornecedor não encontrado" }, { status: 404 });

  const session = await getServerSession(authOptions);
  await prisma.interaction.create({
    data: { providerId: id, type: parsed.data.type, clientId: session?.user?.id ?? null },
  });
  return NextResponse.json({ ok: true }, { status: 201 });
}
