import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";

const schema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, "Link inválido"),
  password: z.string().min(6, "A senha deve ter no mínimo 6 caracteres").max(200),
});

export async function POST(request: Request) {
  const rl = rateLimit(`reset-ip:${clientIp(request.headers)}`, 20, 60 * 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });

  const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
  const reset = await prisma.passwordReset.findUnique({ where: { tokenHash }, include: { user: { select: { isActive: true } } } });
  if (!reset || reset.usedAt || reset.expiresAt < new Date() || !reset.user.isActive) {
    return NextResponse.json({ error: "Este link expirou ou já foi usado. Peça um novo." }, { status: 400 });
  }
  const password = await bcrypt.hash(parsed.data.password, 12);
  await prisma.$transaction([
    prisma.user.update({ where: { id: reset.userId }, data: { password } }),
    prisma.passwordReset.deleteMany({ where: { userId: reset.userId } }),
  ]);
  return NextResponse.json({ message: "Senha alterada. Você já pode entrar." });
}
