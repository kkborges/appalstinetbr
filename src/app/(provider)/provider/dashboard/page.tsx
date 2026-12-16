"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/stat-card";
import { api } from "@/lib/api-client";
import { brl, ORDER_STATUS_COLOR, ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/orders";
import { Package, ShoppingCart, Star, Eye, DollarSign, Plus, AlertTriangle, Loader2 } from "lucide-react";

interface Stats {
  products: { total: number; active: number; lowStock: { id: string; name: string; stock: number | null }[] };
  orders: { total: number; open: number; pending: number; delivered: number; cancelled: number };
  revenue: { total: number; thisMonth: number; avgTicket: number };
  visibility: { views30: number; contacts30: number };
  rating: { avg: number; count: number };
  recentOrders: { id: string; orderNumber: string; status: OrderStatus; total: number; createdAt: string; client: string }[];
  topProducts: { id: string; name: string; quantity: number; revenue: number }[];
  monthly: { month: string; revenue: number }[];
}

export default function ProviderDashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (status === "unauthenticated") router.push("/auth/login?redirect=/provider/dashboard");
  }, [status, router]);

  const load = useCallback(async () => {
    try {
      setStats(await api<Stats>("/api/provider/stats"));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    if (status === "authenticated") load();
  }, [status, load]);

  if (status === "loading") {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-primary"></div>
      </div>
    );
  }

  // Verificação de role (o proxy já barra; isto é a segunda camada)
  if (session?.user?.role && session.user.role !== "PROVIDER") {
    return (
      <div className="flex h-screen items-center justify-center p-8">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Acesso Negado</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-gray-600">Você não tem permissão para acessar o painel de fornecedor.</p>
            <Button onClick={() => router.push("/")} className="w-full">
              Voltar à Página Inicial
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8">
        <p className="mb-4 text-red-600">{error}</p>
        <Button variant="outline" onClick={load}>
          Tentar novamente
        </Button>
      </div>
    );
  }
  if (!stats) {
    return (
      <div className="flex justify-center p-16 text-gray-500">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  const maxRev = Math.max(...stats.monthly.map((m) => m.revenue), 0);

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
        <p className="mt-1 text-gray-600">Resumo do seu negócio</p>
      </div>

      {stats.orders.pending > 0 && (
        <Link href="/provider/orders" className="mb-6 flex items-center gap-3 rounded-md border border-yellow-200 bg-yellow-50 p-4 text-yellow-900 hover:bg-yellow-100">
          <ShoppingCart className="h-5 w-5" />
          <span className="font-medium">
            {stats.orders.pending} pedido(s) aguardando sua confirmação
          </span>
          <span className="ml-auto text-sm underline">Ver pedidos</span>
        </Link>
      )}

      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Produtos" value={stats.products.total} icon={<Package className="h-4 w-4 text-muted-foreground" />}>
          <p className="text-xs text-muted-foreground">{stats.products.active} ativos</p>
        </StatCard>
        <StatCard title="Pedidos" value={stats.orders.total} icon={<ShoppingCart className="h-4 w-4 text-muted-foreground" />}>
          <p className="text-xs text-muted-foreground">
            {stats.orders.open} em andamento · {stats.orders.delivered} entregues
          </p>
        </StatCard>
        <StatCard title="Receita (entregues)" value={brl(stats.revenue.total)} icon={<DollarSign className="h-4 w-4 text-muted-foreground" />}>
          <p className="text-xs text-muted-foreground">
            {brl(stats.revenue.thisMonth)} este mês · ticket {brl(stats.revenue.avgTicket)}
          </p>
        </StatCard>
        <StatCard title="Avaliação" value={stats.rating.count > 0 ? stats.rating.avg.toFixed(1) : "—"} icon={<Star className="h-4 w-4 text-muted-foreground" />}>
          <p className="text-xs text-muted-foreground">{stats.rating.count > 0 ? `${stats.rating.count} avaliação(ões)` : "sem avaliações ainda"}</p>
        </StatCard>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Receita dos últimos 6 meses</CardTitle>
          </CardHeader>
          <CardContent>
            {maxRev === 0 ? (
              <p className="py-10 text-center text-sm text-gray-500">Sua receita aparece aqui quando houver pedidos entregues.</p>
            ) : (
              <div className="flex h-40 items-end justify-between gap-3">
                {stats.monthly.map((m) => (
                  <div key={m.month} className="flex h-full flex-1 flex-col items-center justify-end">
                    <div className="w-full rounded-t bg-blue-500" style={{ height: `${Math.max((m.revenue / maxRev) * 100, m.revenue > 0 ? 3 : 0)}%` }} title={`${m.month}: ${brl(m.revenue)}`} />
                    <div className="mt-2 text-xs text-gray-600">{m.month}</div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Eye className="h-4 w-4" />
              Visibilidade (30 dias)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <div className="text-3xl font-bold">{stats.visibility.views30.toLocaleString("pt-BR")}</div>
              <p className="text-xs text-muted-foreground">visualizações da sua página</p>
            </div>
            <div>
              <div className="text-3xl font-bold">{stats.visibility.contacts30.toLocaleString("pt-BR")}</div>
              <p className="text-xs text-muted-foreground">cliques em ligar/WhatsApp</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Pedidos recentes</CardTitle>
            <Link href="/provider/orders">
              <Button variant="outline" size="sm">
                Ver todos
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {stats.recentOrders.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-500">Nenhum pedido ainda.</p>
            ) : (
              <ul className="divide-y">
                {stats.recentOrders.map((o) => (
                  <li key={o.id} className="flex items-center justify-between py-3 text-sm">
                    <div>
                      <p className="font-medium text-gray-900">{o.orderNumber}</p>
                      <p className="text-xs text-gray-500">
                        {o.client} · {new Date(o.createdAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold">{brl(o.total)}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${ORDER_STATUS_COLOR[o.status]}`}>{ORDER_STATUS_LABEL[o.status]}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Mais vendidos</CardTitle>
            </CardHeader>
            <CardContent>
              {stats.topProducts.length === 0 ? (
                <p className="py-4 text-center text-sm text-gray-500">Sem vendas ainda.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {stats.topProducts.map((p) => (
                    <li key={p.id} className="flex justify-between">
                      <span>{p.name}</span>
                      <span className="text-gray-600">{p.quantity} un.</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {stats.products.lowStock.length > 0 && (
            <Card className="border-orange-200">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-orange-700">
                  <AlertTriangle className="h-4 w-4" />
                  Estoque baixo
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1 text-sm">
                  {stats.products.lowStock.map((p) => (
                    <li key={p.id} className="flex justify-between">
                      <span>{p.name}</span>
                      <span className="font-medium text-orange-700">{p.stock ?? 0} restante(s)</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <Link href="/provider/products/new">
            <Button className="w-full">
              <Plus className="mr-2 h-4 w-4" />
              Novo produto
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
