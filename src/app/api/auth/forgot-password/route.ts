// src/app/api/auth/forgot-password/route.ts
import { NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { emailEnabled, sendMail } from "@/lib/mailer";

const schema = z.object({ email: z.string().trim().toLowerCase().email("E-mail inválido") });
const GENERIC = "Se este e-mail estiver cadastrado, enviamos um link para redefinir a senha. Ele vale por 1 hora.";

export async function POST(request: Request) {
  const ip = rateLimit(`forgot-ip:${clientIp(request.headers)}`, 10, 60 * 60_000);
  if (!ip.ok) return tooManyRequests(ip.retryAfter);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
  const { email } = parsed.data;

  const perEmail = rateLimit(`forgot-email:${email}`, 3, 60 * 60_000);
  if (!perEmail.ok) return NextResponse.json({ message: GENERIC }); // resposta igual: não revela nada

  if (!(await emailEnabled())) {
    return NextResponse.json({ error: "A recuperação por e-mail não está disponível. Peça ao administrador para redefinir sua senha." }, { status: 503 });
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, isActive: true, password: true, _count: { select: { accounts: true } } },
  });
  // Quem entrou só pelo Google/Facebook (sem senha) também recebe o link, para CRIAR uma senha.
  // O link vai para o e-mail da conta, então só o dono do e-mail consegue usá-lo.
  const createsPassword = !!user && !user.password && user._count.accounts > 0;
  if (user?.isActive && (user.password || createsPassword)) {
    const token = randomBytes(32).toString("hex");
    await prisma.$transaction([
      prisma.passwordReset.deleteMany({ where: { userId: user.id } }),
      prisma.passwordReset.create({
        data: { userId: user.id, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 60 * 60_000) },
      }),
    ]);
    const base = (process.env.NEXTAUTH_URL || "").replace(/\/$/, "");
    void sendMail(
      email,
      createsPassword ? "Criação de senha" : "Redefinição de senha",
      createsPassword
        ? "Recebemos um pedido para criar uma senha para a sua conta, que hoje entra pelo Google ou Facebook. O link vale por 1 hora. Se não foi você, ignore este e-mail."
        : "Recebemos um pedido para redefinir a sua senha. O link vale por 1 hora. Se não foi você, ignore este e-mail.",
      {
        url: `${base}/auth/reset-password?token=${token}`,
        label: createsPassword ? "Criar senha" : "Redefinir senha",
      }
    );
  }
  return NextResponse.json({ message: GENERIC });
}
