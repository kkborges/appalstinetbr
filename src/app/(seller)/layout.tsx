"use client";

import { ReactNode } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { LogOut } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { NotificationBell } from "@/components/notifications";
import { appSignOut } from "@/components/pwa/pwa-provider";

export default function SellerLayout({ children }: { children: ReactNode }) {
  const { data: session } = useSession();
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b bg-white print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/seller/dashboard" className="flex items-center gap-2 font-bold text-gray-900">
            <Logo variant="marca" className="h-8 w-auto" />
            Vendedor parceiro
          </Link>
          <div className="flex items-center gap-2">
            <span className="hidden text-sm text-gray-600 sm:inline">{session?.user?.name}</span>
            <NotificationBell />
            <Button variant="outline" size="sm" onClick={() => appSignOut("/auth/login")}>
              <LogOut className="mr-2 h-4 w-4" />
              Sair
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
