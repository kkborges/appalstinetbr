import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { requireProvider } from "@/lib/api-auth";
import { phoneSchema, cepSchema, ufSchema, emptyToUndefined } from "@/lib/br";
import { getPlanState, commissionPercentFor } from "@/lib/plans";
import { getStripeConfig, onlinePaymentsEnabled } from "@/lib/stripe";

export async function GET() {
  try {
    const ctx = await requireProvider("read");
    if (ctx.error) return ctx.error;

    const provider = await prisma.provider.findUnique({
      where: { id: ctx.provider.id },
      include: {
        categories: { include: { category: true } },
        subscription: { include: { plan: true } },
        _count: { select: { products: true, orders: true, reviews: true, interactions: true } },
      },
    });

    if (!provider) {
      return NextResponse.json({ error: "Fornecedor não encontrado" }, { status: 404 });
    }

    // Calculate average rating
    const reviews = await prisma.review.findMany({
      where: { providerId: provider.id },
      select: { rating: true },
    });

    const avgRating =
      reviews.length > 0
        ? reviews.reduce((sum: number, r: { rating: number }) => sum + r.rating, 0) / reviews.length
        : 0;

    return NextResponse.json({
      provider: {
        ...provider,
        onlinePaymentsAvailable: await onlinePaymentsEnabled(),
        feePercent: commissionPercentFor((await getPlanState(provider.id)).plan, (await getStripeConfig())?.feePercent ?? 0),
        avgRating: Math.round(avgRating * 10) / 10,
      },
      memberRole: ctx.memberRole,
    });
  } catch (error) {
    console.error("Provider fetch error:", error);
    return NextResponse.json(
      { error: "Erro ao buscar dados do fornecedor" },
      { status: 500 }
    );
  }
}

const patchSchema = z.object({
  tradeName: z.string().trim().min(2, "Nome fantasia deve ter no mínimo 2 caracteres").nullable().optional(),
  description: z.string().nullable().optional(),
  phone: phoneSchema.optional(),
  whatsapp: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), phoneSchema.nullable().optional()),
  website: z.string().nullable().optional(),
  instagram: z.string().nullable().optional(),
  facebook: z.string().nullable().optional(),
  street: z.string().trim().min(2).optional(),
  number: z.string().trim().min(1).optional(),
  complement: z.string().nullable().optional(),
  neighborhood: z.string().trim().min(2).optional(),
  city: z.string().trim().min(2).optional(),
  state: ufSchema.optional(),
  zipCode: cepSchema.optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  acceptedPayments: z
    .array(z.enum(["CASH_ON_DELIVERY", "PIX", "DEBIT_CARD", "CREDIT_CARD", "ONLINE"]))
    .min(1, "Aceite ao menos uma forma de pagamento")
    .transform((a) => [...new Set(a)])
    .optional(),
  pixKey: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().min(3, "Chave PIX inválida").max(140, "Chave PIX muito longa").nullable().optional()),
  businessHours: z
    .record(
      z.string(),
      z.object({ open: z.string(), close: z.string(), closed: z.boolean() })
    )
    .optional(),
});

// Editar dados do negócio (somente o proprietário). Razão social e documento não são editáveis aqui.
export async function PATCH(request: Request) {
  const ctx = await requireProvider("owner");
  if (ctx.error) return ctx.error;

  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  if (parsed.data.acceptedPayments?.includes("ONLINE")) {
    if (!(await onlinePaymentsEnabled())) return NextResponse.json({ error: "O pagamento online ainda não foi habilitado pelo administrador da plataforma." }, { status: 400 });
    const me = await prisma.provider.findUnique({ where: { id: ctx.provider.id }, select: { stripeOnboarded: true } });
    if (!me?.stripeOnboarded) return NextResponse.json({ error: "Conecte e conclua o cadastro da sua conta Stripe antes de ativar o pagamento online." }, { status: 400 });
  }
  if (parsed.data.acceptedPayments?.includes("PIX") === false) parsed.data.pixKey = null;
  const provider = await prisma.provider.update({
    where: { id: ctx.provider.id },
    data: parsed.data,
  });
  return NextResponse.json({ provider });
}
