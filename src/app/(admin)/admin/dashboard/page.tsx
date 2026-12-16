"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Growth, StatCard } from "@/components/stat-card";
import { api } from "@/lib/api-client";
import { brl } from "@/lib/orders";
import { Store, Users, ShoppingCart, DollarSign, Clock, CheckCircle, XCircle, AlertCircle, TrendingUp, Loader2 } from "lucide-react";

interface Stats {
  providers: { total: number; verified: number; pending: number; inactive: number; growth: number | null };
  users: { total: number; clients: number; inactive: number; growth: number | null };
  orders: { total: number; open: number; delivered: number; cancelled: number; growth: number | null };
  revenue: { total: number; thisMonth: number; growth: number | null; avgTicket: number };
  topCategories: { id: string; name: string; icon: string | null; providers: number; orders: number; revenue: number; share: number }[];
  pendingProviders: { id: string; name: string; city: string; category: string | null; createdAt: string }[];
  activity: { at: string; type: string; status: string; message: string }[];
}

const ICON = {
  completed: <CheckCircle className="h-4 w-4 text-green-600" />,
  pending: <AlertCircle className="h-4 w-4 text-yellow-600" />,
  rejected: <XCircle className="h-4 w-4 text-red-600" />,
  info: <Clock className="h-4 w-4 text-blue-600" />,
} as const;

const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setStats(await api<Stats>("/api/admin/stats"));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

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
  const { providers, users, orders, revenue } = stats;

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Dashboard Administrativo</h1>
        <p className="mt-1 text-gray-600">Visão geral da plataforma com dados em tempo real</p>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Fornecedores" value={providers.total} icon={<Store className="h-4 w-4 text-blue-600" />}>
          <Growth value={providers.growth} />
          <div className="text-xs text-gray-600">
            {providers.verified} verificados · {providers.pending} aguardando · {providers.inactive} desativados
          </div>
        </StatCard>
        <StatCard title="Usuários" value={users.total.toLocaleString("pt-BR")} icon={<Users className="h-4 w-4 text-green-600" />}>
          <Growth value={users.growth} />
          <div className="text-xs text-gray-600">
            {users.clients} clientes · {users.inactive} bloqueados
          </div>
        </StatCard>
        <StatCard title="Pedidos" value={orders.total.toLocaleString("pt-BR")} icon={<ShoppingCart className="h-4 w-4 text-orange-600" />}>
          <Growth value={orders.growth} />
          <div className="text-xs text-gray-600">
            {orders.open} em andamento · {orders.delivered} entregues · {orders.cancelled} cancelados
          </div>
        </StatCard>
        <StatCard title="Receita (pedidos entregues)" value={brl(revenue.total)} icon={<DollarSign className="h-4 w-4 text-purple-600" />}>
          <Growth value={revenue.growth} />
          <div className="text-xs text-gray-600">
            {brl(revenue.thisMonth)} este mês · ticket médio {brl(revenue.avgTicket)}
          </div>
        </StatCard>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" />
              Atividades Recentes
            </CardTitle>
          </CardHeader>
          <CardContent>
            {stats.activity.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-500">Nenhuma atividade ainda.</p>
            ) : (
              <div className="space-y-4">
                {stats.activity.map((a, i) => (
                  <div key={i} className="flex items-start gap-3 border-b pb-3 last:border-0 last:pb-0">
                    {ICON[a.status as keyof typeof ICON] ?? ICON.info}
                    <div className="flex-1">
                      <p className="text-sm text-gray-900">{a.message}</p>
                      <p className="mt-1 text-xs text-gray-500">{when(a.at)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-yellow-600" />
              Fornecedores aguardando verificação ({providers.pending})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {stats.pendingProviders.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-500">Nenhum fornecedor aguardando verificação. 🎉</p>
            ) : (
              <div className="space-y-3">
                {stats.pendingProviders.map((p) => (
                  <div key={p.id} className="flex items-center justify-between rounded-lg border p-3 hover:bg-gray-50">
                    <div>
                      <p className="text-sm font-medium text-gray-900">{p.name}</p>
                      <p className="text-xs text-gray-500">
                        {[p.category, p.city].filter(Boolean).join(" • ")} • cadastro em {new Date(p.createdAt).toLocaleDateString("pt-BR", { timeZone: "UTC" })}
                      </p>
                    </div>
                    <Link href="/admin/providers">
                      <Button size="sm" variant="outline">
                        Revisar
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Categorias
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b text-left text-sm font-medium text-gray-700">
                  <th className="px-4 py-3">Categoria</th>
                  <th className="px-4 py-3">Fornecedores</th>
                  <th className="px-4 py-3">Pedidos entregues</th>
                  <th className="px-4 py-3">Receita</th>
                  <th className="px-4 py-3">Participação</th>
                </tr>
              </thead>
              <tbody>
                {stats.topCategories.map((c) => (
                  <tr key={c.id} className="border-b hover:bg-gray-50">
                    <td className="px-4 py-4 font-medium text-gray-900">
                      {c.icon} {c.name}
                    </td>
                    <td className="px-4 py-4 text-gray-700">{c.providers}</td>
                    <td className="px-4 py-4 text-gray-700">{c.orders}</td>
                    <td className="px-4 py-4 text-gray-700">{brl(c.revenue)}</td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 rounded-full bg-gray-200">
                          <div className="h-2 rounded-full bg-blue-600" style={{ width: `${c.share}%` }} />
                        </div>
                        <span className="w-10 text-right text-xs text-gray-600">{c.share}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
