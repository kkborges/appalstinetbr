import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";

const schema = z.object({
  currentPassword: z.string().min(1, "Informe a senha atual"),
  newPassword: z.string().min(6, "A nova senha deve ter no mínimo 6 caracteres"),
});

// Trocar a própria senha (qualquer usuário autenticado)
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const rl = rateLimit(`password:${session.user.id}`, 5, 15 * 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  }
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { password: true } });
  if (!user?.password || !(await bcrypt.compare(parsed.data.currentPassword, user.password))) {
    return NextResponse.json({ error: "Senha atual incorreta" }, { status: 400 });
  }
  await prisma.user.update({
    where: { id: session.user.id },
    data: { password: await bcrypt.hash(parsed.data.newPassword, 12) },
  });
  return NextResponse.json({ message: "Senha alterada com sucesso" });
}
