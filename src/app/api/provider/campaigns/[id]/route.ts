import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireProvider } from "@/lib/api-auth";
import { serializeCampaign } from "@/lib/campaigns";

const patchSchema = z.object({
  name: z.string().trim().min(3, "Nome deve ter no mínimo 3 caracteres").optional(),
  description: z.string().nullable().optional(),
  startDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Data de início inválida").optional(),
  endDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Data de término inválida").optional(),
  budget: z.number().nonnegative("Orçamento não pode ser negativo").nullable().optional(),
  targetRadius: z.number().int().min(1).max(50).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProvider("write");
  if (ctx.error) return ctx.error;
  const { id } = await params;

  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  // A campanha precisa pertencer ao fornecedor da sessão
  const current = await prisma.campaign.findFirst({ where: { id, providerId: ctx.provider.id } });
  if (!current) return NextResponse.json({ error: "Campanha não encontrada" }, { status: 404 });

  const d = parsed.data;
  const start = d.startDate ? new Date(d.startDate) : current.startDate;
  const end = d.endDate ? new Date(d.endDate) : current.endDate;
  if (end < start) {
    return NextResponse.json({ error: "A data de término deve ser igual ou posterior à data de início" }, { status: 400 });
  }
  const campaign = await prisma.campaign.update({
    where: { id },
    data: {
      ...(d.name !== undefined && { name: d.name }),
      ...(d.description !== undefined && { description: d.description }),
      ...(d.budget !== undefined && { budget: d.budget }),
      ...(d.targetRadius !== undefined && { targetRadius: d.targetRadius }),
      ...(d.isActive !== undefined && { isActive: d.isActive }),
      startDate: start,
      endDate: end,
    },
  });
  return NextResponse.json({ campaign: serializeCampaign(campaign) });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireProvider("write");
  if (ctx.error) return ctx.error;
  const { id } = await params;

  const result = await prisma.campaign.deleteMany({ where: { id, providerId: ctx.provider.id } });
  if (result.count === 0) return NextResponse.json({ error: "Campanha não encontrada" }, { status: 404 });
  return NextResponse.json({ message: "Campanha removida com sucesso" });
}
