import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { onlyDigits, validateDocument } from "@/lib/document";
import { isUniqueViolation } from "@/lib/api-auth";
import { getSettings } from "@/lib/settings";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { phoneSchema, cepSchema, ufSchema, emptyToUndefined } from "@/lib/br";
import { startInitialSubscription } from "@/lib/plans";
import { findSellerByCode } from "@/lib/commissions";

const schema = z.object({
  // acesso
  name: z.string().trim().min(3, "Nome do responsável deve ter no mínimo 3 caracteres"),
  email: z.string().email("Email inválido"),
  password: z.string().min(6, "Senha deve ter no mínimo 6 caracteres"),
  // negócio
  legalName: z.string().trim().min(3, "Razão social / nome deve ter no mínimo 3 caracteres"),
  tradeName: z.string().trim().min(2).optional(),
  document: z.string().refine(validateDocument, "CPF ou CNPJ inválido"),
  description: z.string().trim().max(1000).optional(),
  phone: phoneSchema,
  whatsapp: z.preprocess(emptyToUndefined, phoneSchema.optional()),
  // (formato BR validado em @/lib/br)
  // endereço e localização
  street: z.string().trim().min(2, "Informe a rua"),
  number: z.string().trim().min(1, "Informe o número"),
  complement: z.string().trim().optional(),
  neighborhood: z.string().trim().min(2, "Informe o bairro"),
  city: z.string().trim().min(2, "Informe a cidade"),
  state: ufSchema,
  zipCode: cepSchema,
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  ref: z.string().trim().max(20).optional(), // código do vendedor parceiro (link/QR)
  categoryIds: z.array(z.string().min(1)).min(1, "Escolha ao menos uma categoria").max(5, "Escolha no máximo 5 categorias"),
});

// Cadastro público de fornecedor: cria a conta (PROVIDER) e o negócio, ainda NÃO verificado
export async function POST(request: Request) {
  const rl = rateLimit(`register:${clientIp(request.headers)}`, 10, 60 * 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter, "Muitos cadastros deste endereço. Tente novamente mais tarde.");
  if (!(await getSettings()).allowRegistration) {
    return NextResponse.json({ error: "Novos cadastros estão temporariamente desativados." }, { status: 403 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  const { name, email, password, categoryIds, document, ref, ...business } = parsed.data;
  const seller = await findSellerByCode(ref);
  const doc = onlyDigits(document);

  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    return NextResponse.json({ error: "Email já cadastrado" }, { status: 409 });
  }
  if (await prisma.provider.findUnique({ where: { document: doc }, select: { id: true } })) {
    return NextResponse.json({ error: "Este CPF/CNPJ já está cadastrado" }, { status: 409 });
  }
  const found = await prisma.category.count({ where: { id: { in: categoryIds } } });
  if (found !== new Set(categoryIds).size) {
    return NextResponse.json({ error: "Categoria inválida" }, { status: 400 });
  }

  try {
    const provider = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name, email, phone: business.phone, role: "PROVIDER", password: await bcrypt.hash(password, 12) },
      });
      return tx.provider.create({
        data: {
          ...business,
          state: business.state.toUpperCase(),
          document: doc,
          userId: user.id,
          sellerId: seller?.userId ?? null,
          categories: { create: [...new Set(categoryIds)].map((categoryId) => ({ categoryId })) },
        },
        select: { id: true, tradeName: true, legalName: true, isVerified: true },
      });
    });
    await startInitialSubscription(provider.id).catch((e) => console.error("subscription init error:", e));
    return NextResponse.json({ provider }, { status: 201 });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return NextResponse.json({ error: "Email ou CPF/CNPJ já cadastrado" }, { status: 409 });
    }
    console.error("Provider register error:", error);
    return NextResponse.json({ error: "Erro ao cadastrar fornecedor" }, { status: 500 });
  }
}
