import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { seedBase } from "./seed-base";

const prisma = new PrismaClient();

const WEAK = new Set(["admin123", "password", "senha123", "12345678", "123456789012", "provider123"]);

/**
 * Seed de PRODUÇÃO: categorias/planos + a primeira conta de administrador.
 * ADMIN_EMAIL e ADMIN_PASSWORD vêm do ambiente. É idempotente: se o admin já existe, nada é alterado
 * (a senha só muda com ADMIN_RESET_PASSWORD=true).
 */
async function main() {
  await seedBase(prisma);

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.log("ℹ️  ADMIN_EMAIL/ADMIN_PASSWORD não definidos: nenhum administrador criado.");
    return;
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("ADMIN_EMAIL inválido");
  if (password.length < 12 || WEAK.has(password.toLowerCase())) {
    throw new Error("ADMIN_PASSWORD fraca: use no mínimo 12 caracteres e nada óbvio.");
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.role !== "ADMIN") {
    throw new Error(`Já existe uma conta ${existing.role} com o email ${email}; escolha outro ADMIN_EMAIL.`);
  }
  if (existing) {
    if (process.env.ADMIN_RESET_PASSWORD === "true") {
      await prisma.user.update({ where: { email }, data: { password: await bcrypt.hash(password, 12), isActive: true } });
      console.log(`🔑 Senha do administrador ${email} redefinida.`);
    } else {
      console.log(`ℹ️  Administrador ${email} já existe: nada alterado.`);
    }
    return;
  }
  await prisma.user.create({
    data: { email, name: process.env.ADMIN_NAME?.trim() || "Administrador", role: "ADMIN", password: await bcrypt.hash(password, 12) },
  });
  console.log(`✅ Administrador criado: ${email}`);
}

main()
  .catch((e) => {
    console.error("❌", e.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
