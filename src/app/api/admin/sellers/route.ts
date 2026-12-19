import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/api-auth";
import { generateSellerCode } from "@/lib/commissions";
import { emptyToUndefined, phoneSchema } from "@/lib/br";

const num = (v: unknown) => (v === "" || v == null ? undefined : Number(v));

// Lista vendedores com o funil (cadastros → ativados → pagantes) e os totais de comissão.
export async function GET() {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const sellers = await prisma.user.findMany({
    where: { role: "SELLER" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, name: true, email: true, phone: true, isActive: true, createdAt: true,
      sellerProfile: true,
      referredProviders: { select: { id: true, subscription: { select: { status: true, plan: { select: { slug: true } } } } } },
      commissions: { select: { type: true, status: true, amount: true, providerId: true } },
    },
  });
  const out = sellers.map((s) => {
    const sum = (st: string) => s.commissions.filter((c) => c.status === st).reduce((a, c) => a + Number(c.amount), 0);
    const activated = new Set(s.commissions.filter((c) => c.type === "ACTIVATION" && c.status !== "CANCELLED").map((c) => c.providerId)).size;
    const paying = new Set(s.commissions.filter((c) => c.type === "SUBSCRIPTION" && c.status !== "CANCELLED").map((c) => c.providerId)).size;
    const p = s.sellerProfile;
    return {
      id: s.id, name: s.name, email: s.email, phone: s.phone, isActive: s.isActive, createdAt: s.createdAt,
      profile: p && { ...p, commissionPercent: p.commissionPercent == null ? null : Number(p.commissionPercent), activationBounty: p.activationBounty == null ? null : Number(p.activationBounty) },
      stats: { visits: p?.visits ?? 0, registered: s.referredProviders.length, activated, paying, pending: sum("PENDING"), approved: sum("APPROVED"), paid: sum("PAID") },
    };
  });
  return NextResponse.json({ sellers: out }, { headers: { "Cache-Control": "no-store" } });
}

const createSchema = z.object({
  name: z.string().trim().min(3, "Nome deve ter no mínimo 3 caracteres").max(100),
  email: z.string().trim().toLowerCase().email("E-mail inválido"),
  phone: z.preprocess(emptyToUndefined, phoneSchema.optional()),
  password: z.string().min(6, "Senha deve ter no mínimo 6 caracteres").max(200),
  commissionPercent: z.preprocess(num, z.number().min(0).max(50, "Comissão máxima: 50%").optional()),
  activationBounty: z.preprocess(num, z.number().min(0).max(10000).optional()),
  pixKey: z.preprocess(emptyToUndefined, z.string().trim().min(3).max(140).optional()),
});

// Cadastrar vendedor parceiro (somente ADMIN)
export async function POST(request: Request) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  const d = parsed.data;
  if (await prisma.user.findUnique({ where: { email: d.email }, select: { id: true } })) return NextResponse.json({ error: "E-mail já cadastrado" }, { status: 409 });
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const user = await prisma.user.create({
        data: {
          name: d.name, email: d.email, phone: d.phone, role: "SELLER", password: await bcrypt.hash(d.password, 12),
          sellerProfile: { create: { code: generateSellerCode(d.name), commissionPercent: d.commissionPercent, activationBounty: d.activationBounty, pixKey: d.pixKey } },
        },
        select: { id: true, sellerProfile: { select: { code: true } } },
      });
      return NextResponse.json({ seller: { id: user.id, code: user.sellerProfile?.code } }, { status: 201 });
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002") throw e;
      if (await prisma.user.findUnique({ where: { email: d.email }, select: { id: true } })) return NextResponse.json({ error: "E-mail já cadastrado" }, { status: 409 });
      // colisão de código: tenta outro
    }
  }
  return NextResponse.json({ error: "Não foi possível gerar um código único. Tente de novo." }, { status: 500 });
}
