import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";

const schema = z.object({ sellerId: z.string().min(1).nullable() });

// Define (ou remove) o vendedor que trouxe o fornecedor — somente ADMIN. Não mexe em comissões já geradas.
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  if (parsed.data.sellerId && !(await prisma.sellerProfile.findUnique({ where: { userId: parsed.data.sellerId } })))
    return NextResponse.json({ error: "Vendedor não encontrado" }, { status: 404 });
  const r = await prisma.provider.updateMany({ where: { id }, data: { sellerId: parsed.data.sellerId } });
  if (r.count === 0) return NextResponse.json({ error: "Fornecedor não encontrado" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
