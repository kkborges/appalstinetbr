import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole, isUniqueViolation } from "@/lib/api-auth";
import { phoneSchema, cepSchema, ufSchema, emptyToUndefined } from "@/lib/br";

const userSelect = {
  id: true, name: true, email: true, phone: true, role: true, isActive: true, createdAt: true,
  provider: { select: { id: true, tradeName: true, legalName: true } },
  _count: { select: { orders: true } },
} as const;

// Lista usuários (somente ADMIN)
export async function GET() {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;
  const users = await prisma.user.findMany({ orderBy: { createdAt: "desc" }, select: userSelect });
  return NextResponse.json({ users });
}

const createSchema = z.object({
  name: z.string().trim().min(3, "Nome deve ter no mínimo 3 caracteres"),
  email: z.string().email("Email inválido"),
  password: z.string().min(6, "Senha deve ter no mínimo 6 caracteres"),
  phone: z.preprocess(emptyToUndefined, phoneSchema.optional()),
  role: z.enum(["CLIENT", "FISCAL", "ADMIN"]),
});

// Criar conta interna (ADMIN/FISCAL) ou cliente — somente ADMIN
export async function POST(request: Request) {
  const guard = await requireRole("ADMIN");
  if (guard.error) return guard.error;

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  const { password, ...data } = parsed.data;
  try {
    const user = await prisma.user.create({
      data: { ...data, password: await bcrypt.hash(password, 12) },
      select: userSelect,
    });
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    if (isUniqueViolation(error)) return NextResponse.json({ error: "Email já cadastrado" }, { status: 409 });
    console.error("Admin user create error:", error);
    return NextResponse.json({ error: "Erro ao criar usuário" }, { status: 500 });
  }
}
