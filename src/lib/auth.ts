import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import { prisma } from "@/lib/prisma";
import { clientIp, rateLimit, resetRateLimit } from "@/lib/rate-limit";
import bcrypt from "bcryptjs";

// Define UserRole type locally to avoid Prisma generation issues
type UserRole = "CLIENT" | "PROVIDER" | "ADMIN" | "FISCAL";

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    }),
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Email e senha são obrigatórios");
        }

        // Limite de tentativas: por IP+email (força bruta numa conta) e por IP (varredura de contas)
        const ip = clientIp(req?.headers as Record<string, string | string[] | undefined> | undefined);
        const pairKey = `login:${ip}:${credentials.email.toLowerCase()}`;
        const pair = rateLimit(pairKey, 8, 15 * 60_000);
        const perIp = rateLimit(`login:ip:${ip}`, 40, 15 * 60_000);
        if (!pair.ok || !perIp.ok) {
          throw new Error("Muitas tentativas de login. Tente novamente em alguns minutos.");
        }

        const user = await prisma.user.findUnique({
          where: {
            email: credentials.email,
          },
        });

        if (!user || !user.password) {
          throw new Error("Credenciais inválidas");
        }

        if (!user.isActive) {
          throw new Error("Conta desativada. Entre em contato com o suporte.");
        }

        const isPasswordValid = await bcrypt.compare(
          credentials.password,
          user.password
        );

        if (!isPasswordValid) {
          throw new Error("Credenciais inválidas");
        }

        resetRateLimit(pairKey); // login correto zera o contador deste IP+email
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          image: user.image,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      } else if (token.id) {
        // Revalida a cada leitura de sessão: conta desativada ou removida perde o acesso
        // (lançar erro aqui faz o NextAuth tratar a sessão como inexistente)
        const current = await prisma.user.findUnique({
          where: { id: token.id as string },
          select: { isActive: true, role: true },
        });
        if (!current || !current.isActive) {
          throw new Error("Conta desativada");
        }
        token.role = current.role;
      }

      // Update token if session is updated
      if (trigger === "update" && session) {
        token = { ...token, ...session };
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as UserRole;
      }
      return session;
    },
  },
  pages: {
    signIn: "/auth/login",
    error: "/auth/error",
  },
  session: {
    strategy: "jwt",
  },
  secret: process.env.NEXTAUTH_SECRET,
};
