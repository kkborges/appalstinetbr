import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireProvider, isUniqueViolation } from "@/lib/api-auth";
import { phoneSchema, cepSchema, ufSchema, emptyToUndefined } from "@/lib/br";

const userSelect = { id: true, name: true, email: true, phone: true, isActive: true, createdAt: true } as const;

// Equipe do fornecedor: proprietário + membros
export async function GET() {
  const ctx = await requireProvider("read");
  if (ctx.error) return ctx.error;

  const [owner, members] = await Promise.all([
    prisma.user.findUnique({ where: { id: ctx.provider.userId }, select: userSelect }),
    prisma.providerUser.findMany({
      where: { providerId: ctx.provider.id },
      orderBy: { createdAt: "asc" },
      include: { user: { select: userSelect } },
    }),
  ]);
  return NextResponse.json({ owner, members, myRole: ctx.memberRole });
}

const createSchema = z.object({
  name: z.string().trim().min(3, "Nome deve ter no mínimo 3 caracteres"),
  email: z.string().email("Email inválido"),
  password: z.string().min(6, "Senha deve ter no mínimo 6 caracteres"),
  phone: z.preprocess(emptyToUndefined, phoneSchema.optional()),
  role: z.enum(["OPERATOR", "VIEWER"]),
});

// Adicionar membro (somente o proprietário). Cria o acesso já vinculado ao fornecedor.
export async function POST(request: Request) {
  const ctx = await requireProvider("owner");
  if (ctx.error) return ctx.error;

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  const { role, password, ...data } = parsed.data;
  try {
    const member = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { ...data, password: await bcrypt.hash(password, 12), role: "PROVIDER" },
        select: userSelect,
      });
      const link = await tx.providerUser.create({ data: { providerId: ctx.provider.id, userId: user.id, role } });
      return { ...link, user };
    });
    return NextResponse.json({ member }, { status: 201 });
  } catch (error) {
    if (isUniqueViolation(error)) return NextResponse.json({ error: "Email já cadastrado" }, { status: 409 });
    console.error("Team create error:", error);
    return NextResponse.json({ error: "Erro ao adicionar membro" }, { status: 500 });
  }
}
