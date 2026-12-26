// src/components/client-header.tsx
"use client";

import { Logo } from "@/components/brand/logo";
import { useEffect, useState } from "react";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { ShoppingCart, Package, LogOut, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCartStore } from "@/lib/cart-store";
import { useSiteSettings } from "@/lib/use-site-settings";
import { NotificationBell } from "@/components/notifications";
import { appSignOut } from "@/components/pwa/pwa-provider";
import { UserAvatar } from "@/components/account/avatar";

/** Cabeçalho das páginas do cliente: carrinho com contador, pedidos, minha conta e entrar/sair. */
export function ClientHeader() {
  const { data: session } = useSession();
  const count = useCartStore((s) => s.items.reduce((n, i) => n + i.quantity, 0));
  const site = useSiteSettings();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const role = session?.user?.role;
  return (
    <header className="border-b bg-white shadow-sm">
      <div className="container mx-auto flex items-center justify-between px-4 py-3">
        <Link href="/marketplace" className="flex items-center gap-2 text-xl font-bold text-gray-900">
          <Logo className="h-9 w-auto" />
          <span className="sr-only">{site.siteName}</span>
        </Link>
        <nav className="flex items-center gap-2">
          {role === "CLIENT" && (
            <Link href="/marketplace/orders">
              <Button variant="ghost" size="sm">
                <Package className="mr-2 h-4 w-4" />
                Meus pedidos
              </Button>
            </Link>
          )}
          {session && <NotificationBell />}
          <Link href="/marketplace/cart" aria-label="Carrinho">
            <Button variant="ghost" size="sm" className="relative">
              <ShoppingCart className="mr-2 h-4 w-4" />
              Carrinho
              {mounted && count > 0 && (
                <span data-testid="cart-count" className="ml-2 rounded-full bg-blue-600 px-2 py-0.5 text-xs font-semibold text-white">
                  {count}
                </span>
              )}
            </Button>
          </Link>
          {session ? (
            <>
              {role === "CLIENT" ? (
                <Link href="/marketplace/account" aria-label="Minha conta" className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-gray-100">
                  <UserAvatar name={session.user.name} image={session.user.image} />
                  <span className="hidden text-sm text-gray-700 md:inline">Minha conta</span>
                </Link>
              ) : (
                <span className="hidden text-sm text-gray-600 md:inline">Olá, {session.user.name}</span>
              )}
              <Button variant="outline" size="sm" onClick={() => appSignOut("/")}>
                <LogOut className="mr-2 h-4 w-4" />
                Sair
              </Button>
            </>
          ) : (
            <>
              <Link href="/auth/login?redirect=/marketplace">
                <Button variant="outline" size="sm">Entrar</Button>
              </Link>
              <Link href="/auth/register">
                <Button size="sm">Cadastrar</Button>
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
