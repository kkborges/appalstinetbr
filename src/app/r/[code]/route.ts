import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { findSellerByCode } from "@/lib/commissions";

// Link/QR do vendedor: guarda o código por 30 dias e leva à página de apresentação para fornecedores (que leva ao cadastro).
export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const seller = await findSellerByCode(code);
  // Redirecionamento RELATIVO: funciona atrás de proxy/domínio sem depender do host que o servidor enxerga
  const redirect = (path: string) => new NextResponse(null, { status: 307, headers: { Location: path } });
  if (!seller) return redirect("/para-fornecedores");
  const jar = await cookies();
  const already = jar.get("ref")?.value === seller.code;
  if (!already) await prisma.sellerProfile.update({ where: { id: seller.id }, data: { visits: { increment: 1 } } }).catch(() => {});
  const res = redirect(`/para-fornecedores?ref=${encodeURIComponent(seller.code)}`);
  // legível pelo navegador (sem httpOnly) para a página de cadastro preencher o código
  res.cookies.set("ref", seller.code, { maxAge: 30 * 86_400, path: "/", sameSite: "lax", secure: (process.env.NEXTAUTH_URL || "").startsWith("https://") });
  return res;
}
