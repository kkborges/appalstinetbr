import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";

const int = (max: number) => z.number().int("Use números inteiros").min(0, "Não pode ser negativo").max(max);
const schema = z
  .object({
    description: z.string().trim().max(300).nullable(),
    price: z.number().min(0, "Preço não pode ser negativo").max(100000),
    maxProducts: int(100000),
    maxCategories: int(100),
    maxPhotosPerProduct: int(100),
    maxFeaturedProducts: int(1000),
    maxOrdersPerMonth: int(1000000),
    commissionPercent: z.number().min(0, "Comissão não pode ser negativa").max(50, "Comissão máxima: 50%"),
    extraOrderFee: z.number().min(0).max(1000),
    hasEcommerce: z.boolean(),
    hasCampaigns: z.boolean(),
    maxCampaignsPerMonth: int(1000),
    hasAdvancedReports: z.boolean(),
    isActive: z.boolean(),
  })
  .partial();

// Editar limites e preço de um plano (somente ADMIN). O plano Gratuito não pode ser desativado nem ter preço.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  const plan = await prisma.plan.findUnique({ where: { id } });
  if (!plan) return NextResponse.json({ error: "Plano não encontrado" }, { status: 404 });
  if (plan.slug === "free" && (parsed.data.isActive === false || (parsed.data.price ?? 0) > 0)) {
    return NextResponse.json({ error: "O plano Gratuito precisa continuar ativo e sem preço." }, { status: 400 });
  }
  const updated = await prisma.plan.update({ where: { id }, data: parsed.data });
  return NextResponse.json({ plan: { ...updated, price: Number(updated.price), commissionPercent: Number(updated.commissionPercent), extraOrderFee: Number(updated.extraOrderFee) } });
}
