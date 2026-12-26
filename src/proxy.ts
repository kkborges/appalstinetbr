// src/proxy.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

// Proteção central das áreas restritas:
//  - /admin/*    -> ADMIN (FISCAL pode acessar somente /admin/fiscal)
//  - /provider/* -> PROVIDER
//  - /seller/*   -> SELLER (vendedor parceiro)
//  - /marketplace/orders, /marketplace/account -> CLIENT
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });

  if (!token) {
    const loginUrl = new URL("/auth/login", req.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const role = token.role as string | undefined;
  let allowed: string[];

  if (pathname.startsWith("/marketplace/orders") || pathname.startsWith("/marketplace/account")) {
    allowed = ["CLIENT"];
  } else if (pathname.startsWith("/seller")) {
    allowed = ["SELLER"];
  } else if (pathname.startsWith("/admin")) {
    allowed = pathname.startsWith("/admin/fiscal") ? ["ADMIN", "FISCAL"] : ["ADMIN"];
  } else {
    allowed = ["PROVIDER"];
  }

  if (!role || !allowed.includes(role)) {
    // A página inicial redireciona cada papel para o seu painel
    return NextResponse.redirect(new URL("/", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/provider/:path*", "/seller/:path*", "/marketplace/orders", "/marketplace/account"],
};
