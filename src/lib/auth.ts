// src/lib/auth.ts
import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import FacebookProvider from "next-auth/providers/facebook";
import { getIntegration } from "@/lib/integrations";
import { getSettings } from "@/lib/settings";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import { prisma } from "@/lib/prisma";
import { clientIp, rateLimit, resetRateLimit } from "@/lib/rate-limit";
import bcrypt from "bcryptjs";

// Define UserRole type locally to avoid Prisma generation issues
type UserRole = "CLIENT" | "PROVIDER" | "ADMIN" | "FISCAL" | "SELLER";

/**
 * Regras do login social. Devolve true (permitido) ou o caminho de erro.
 * Só CLIENT e FISCAL entram por rede social (ADMIN e PROVIDER usam e-mail e senha); conta desativada nunca entra;
 * cadastro novo respeita a configuração "permitir cadastros"; e-mail precisa existir e, quando o provedor informa, estar verificado.
 */
export async function checkOAuthSignIn(i: { email?: string | null; provider: string; emailVerified?: boolean }): Promise<true | string> {
  const email = (i.email || "").trim().toLowerCase();
  if (!email) return "/auth/login?error=OAuthNoEmail";
  if (i.emailVerified === false) return "/auth/login?error=OAuthEmailNotVerified";
  const existing = await prisma.user.findUnique({ where: { email }, select: { isActive: true, role: true } });
  if (existing) {
    if (!existing.isActive) return "/auth/login?error=OAuthDisabled";
    if (existing.role !== "CLIENT" && existing.role !== "FISCAL") return "/auth/login?error=OAuthRoleNotAllowed";
    return true;
  }
  if (!(await getSettings()).allowRegistration) return "/auth/login?error=RegistrationClosed";
  return true;
}

/** Opções do NextAuth + provedores sociais configurados em Admin › Integrações (variáveis de ambiente como reserva). */
export async function getAuthOptions(): Promise<NextAuthOptions> {
  const d = await getIntegration("oauth").catch(() => null);
  const gId = (d?.config.googleClientId as string) || process.env.GOOGLE_CLIENT_ID || "";
  const gSecret = d?.secrets.googleClientSecret || process.env.GOOGLE_CLIENT_SECRET || "";
  const fId = (d?.config.facebookClientId as string) || process.env.FACEBOOK_CLIENT_ID || "";
  const fSecret = d?.secrets.facebookClientSecret || process.env.FACEBOOK_CLIENT_SECRET || "";
  const extra = [];
  // allowDangerousEmailAccountLinking é seguro aqui: o callback signIn só libera CLIENT/FISCAL e e-mail verificado
  if (gId && gSecret) extra.push(GoogleProvider({ clientId: gId, clientSecret: gSecret, allowDangerousEmailAccountLinking: true }));
  if (fId && fSecret) extra.push(FacebookProvider({ clientId: fId, clientSecret: fSecret, allowDangerousEmailAccountLinking: true }));
  return { ...authOptions, providers: [...authOptions.providers, ...extra] };
}

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  providers: [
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
    async signIn({ user, account, profile }) {
      if (!account || account.type !== "oauth") return true;
      return checkOAuthSignIn({
        email: user.email,
        provider: account.provider,
        emailVerified: (profile as { email_verified?: boolean } | undefined)?.email_verified,
      });
    },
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

      // Atualização da sessão (useSession().update): NUNCA copia dados vindos do navegador para o token,
      // porque o cliente controla esse conteúdo.
      // Só relê do banco o nome e a foto, que são os únicos campos que a "Minha conta" altera.
      if (trigger === "update" && token.id) {
        void session; // conteúdo enviado pelo cliente é ignorado de propósito
        const fresh = await prisma.user.findUnique({
          where: { id: token.id as string },
          select: { name: true, image: true },
        });
        if (fresh) {
          token.name = fresh.name;
          token.picture = fresh.image ?? null;
        }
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
