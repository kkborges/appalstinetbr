"use client";

import { Logo } from "@/components/brand/logo";
import { ReactNode, useEffect, useState } from "react";
import { NotificationBell } from "@/components/notifications";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  Users,
  Megaphone,
  Settings,
  LogOut,
  Store,
  Gem,
  QrCode
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { appSignOut } from "@/components/pwa/pwa-provider";

const menuItems = [
  { href: "/provider/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/provider/products", label: "Produtos", icon: Package },
  { href: "/provider/orders", label: "Pedidos", icon: ShoppingBag },
  { href: "/provider/users", label: "Usuários", icon: Users },
  { href: "/provider/campaigns", label: "Campanhas", icon: Megaphone },
  { href: "/provider/divulgar", label: "Divulgar", icon: QrCode },
  { href: "/provider/plan", label: "Meu plano", icon: Gem },
  { href: "/provider/settings", label: "Configurações", icon: Settings },
];

function PlanBanner() {
  const pathname = usePathname();
  const [info, setInfo] = useState<{ status: string; daysLeft: number | null } | null>(null);
  useEffect(() => {
    fetch("/api/provider/plan")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setInfo({ status: d.current.status, daysLeft: d.current.trialDaysLeft }))
      .catch(() => {});
  }, [pathname]);
  if (!info || pathname === "/provider/plan") return null;
  const msg =
    info.status === "TRIAL" && info.daysLeft !== null && info.daysLeft <= 14
      ? `Seu teste grátis termina em ${info.daysLeft} dia(s). Escolha um plano para manter os recursos.`
      : info.status === "SUSPENDED"
      ? "Não conseguimos cobrar a sua assinatura. Atualize a forma de pagamento."
      : null;
  if (!msg) return null;
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 print:hidden border-b border-amber-200 bg-amber-50 px-6 py-2 text-sm text-amber-900">
      <span>{msg}</span>
      <Link href="/provider/plan" className="font-medium underline">Ver planos</Link>
    </div>
  );
}

export default function ProviderLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data: session } = useSession();

  return (
    <div className="flex h-screen bg-gray-100">
      {/* Sidebar */}
      <aside className="w-64 bg-white shadow-lg flex flex-col print:hidden">
        {/* Logo */}
        <div className="p-6 border-b">
          <Link href="/provider/dashboard" className="flex items-center gap-2">
            <Logo variant="marca" className="h-9 w-auto" />
            <div>
              <h1 className="text-xl font-bold text-gray-900">Fornecedor</h1>
              <p className="text-xs text-gray-500">Painel de Controle</p>
            </div>
          </Link>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4 space-y-2">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href || pathname?.startsWith(item.href + "/");

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                  isActive
                    ? "bg-blue-50 text-blue-600 font-medium"
                    : "text-gray-700 hover:bg-gray-50"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* User Info & Logout */}
        <div className="p-4 border-t">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-gray-900">{session?.user?.name}</p>
              <p className="truncate text-xs text-gray-500">{session?.user?.email}</p>
            </div>
            <NotificationBell align="left" />
          </div>
          <Button
            variant="outline"
            className="w-full justify-start"
            onClick={() => appSignOut("/auth/login")}
          >
            <LogOut className="mr-2 h-4 w-4" />
            Sair
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        <PlanBanner />
        {children}
      </main>
    </div>
  );
}
