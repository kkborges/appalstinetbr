import NextAuth from "next-auth";
import { getAuthOptions } from "@/lib/auth";

// Os provedores sociais vêm do banco (Admin › Integrações), então as opções são montadas a cada requisição.
async function handler(req: Request, ctx: { params: Promise<{ nextauth: string[] }> }) {
  return NextAuth(req as never, ctx as never, await getAuthOptions());
}

export { handler as GET, handler as POST };
