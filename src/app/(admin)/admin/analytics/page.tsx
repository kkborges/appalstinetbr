"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { brl } from "@/lib/orders";
import { Store, ShoppingCart, DollarSign, Calendar, Loader2 } from "lucide-react";

interface Stats {
  monthly: { month: string; revenue: number; orders: number; newUsers: number; newProviders: number }[];
  topProviders: { id: string; name: string; revenue: number; orders: number }[];
  topCategories: { id: string; name: string; icon: string | null; revenue: number; orders: number; share: number }[];
}

const PERIODS = [
  { months: 3, label: "Últimos 3 meses" },
  { months: 6, label: "Últimos 6 meses" },
  { months: 12, label: "Últimos 12 meses" },
];

export default function AnalyticsPage() {
  const [months, setMonths] = useState(6);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (m: number) => {
    setLoading(true);
    try {
      setStats(await api<Stats>(`/api/admin/stats?months=${m}`));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load(months);
  }, [load, months]);

  const monthly = stats?.monthly ?? [];
  const maxRevenue = Math.max(...monthly.map((d) => d.revenue), 0);
  const totalRevenue = monthly.reduce((s, d) => s + d.revenue, 0);
  const hasData = monthly.some((d) => d.revenue > 0 || d.orders > 0);

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Analytics</h1>
        <p className="mt-1 text-gray-600">Receita considera apenas pedidos entregues, no mês da entrega</p>
      </div>

      <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Período">
        {PERIODS.map((p) => (
          <button
            key={p.months}
            aria-pressed={months === p.months}
            onClick={() => setMonths(p.months)}
            className={`rounded-md px-4 py-2 text-sm font-medium ${months === p.months ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {error ? (
        <div>
          <p className="mb-4 text-red-600">{error}</p>
          <Button variant="outline" onClick={() => load(months)}>
            Tentar novamente
          </Button>
        </div>
      ) : !stats ? (
        <div className="flex justify-center py-16 text-gray-500">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : (
        <div className={loading ? "opacity-60 transition-opacity" : ""}>
          <Card className="mb-8">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DollarSign className="h-5 w-5" />
                Receita mensal — {brl(totalRevenue)} no período
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!hasData ? (
                <p className="py-12 text-center text-gray-500">Ainda não há pedidos neste período.</p>
              ) : (
                <div className="flex h-64 items-end justify-between gap-3" data-testid="revenue-chart">
                  {monthly.map((d) => {
                    const h = maxRevenue > 0 ? Math.max((d.revenue / maxRevenue) * 100, d.revenue > 0 ? 3 : 0) : 0;
                    return (
                      <div key={d.month} className="flex h-full flex-1 flex-col items-center justify-end">
                        <span className="mb-1 text-xs text-gray-600">{d.revenue > 0 ? brl(d.revenue) : ""}</span>
                        <div className="w-full rounded-t bg-blue-500" style={{ height: `${h}%` }} title={`${d.month}: ${brl(d.revenue)}`} />
                        <div className="mt-2 text-xs font-medium text-gray-600">{d.month}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Store className="h-5 w-5" />
                  Top fornecedores (receita)
                </CardTitle>
              </CardHeader>
              <CardContent>
                {stats.topProviders.length === 0 ? (
                  <p className="py-6 text-center text-sm text-gray-500">Nenhum pedido entregue ainda.</p>
                ) : (
                  <div className="space-y-3">
                    {stats.topProviders.map((p, i) => (
                      <div key={p.id} className="flex items-center justify-between rounded-lg bg-gray-50 p-3">
                        <div>
                          <div className="font-medium text-gray-900">
                            {i + 1}. {p.name}
                          </div>
                          <div className="text-sm text-gray-500">{p.orders} pedido(s) entregue(s)</div>
                        </div>
                        <div className="font-bold text-gray-900">{brl(p.revenue)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShoppingCart className="h-5 w-5" />
                  Categorias (receita)
                </CardTitle>
              </CardHeader>
              <CardContent>
                {stats.topCategories.every((c) => c.revenue === 0) ? (
                  <p className="py-6 text-center text-sm text-gray-500">Nenhuma venda por categoria ainda.</p>
                ) : (
                  <div className="space-y-4">
                    {stats.topCategories
                      .filter((c) => c.revenue > 0)
                      .map((c) => (
                        <div key={c.id}>
                          <div className="mb-1 flex items-center justify-between">
                            <span className="font-medium text-gray-900">
                              {c.icon} {c.name}
                            </span>
                            <span className="text-sm font-bold">{brl(c.revenue)}</span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-gray-200">
                            <div className="h-2.5 rounded-full bg-blue-600" style={{ width: `${c.share}%` }} />
                          </div>
                          <div className="mt-1 flex justify-between text-xs text-gray-500">
                            <span>{c.orders} pedido(s)</span>
                            <span>{c.share}%</span>
                          </div>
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
                <Calendar className="h-5 w-5" />
                Métricas mensais
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b text-left text-sm font-medium text-gray-700">
                      <th className="px-4 py-3">Mês</th>
                      <th className="px-4 py-3">Receita</th>
                      <th className="px-4 py-3">Pedidos</th>
                      <th className="px-4 py-3">Novos usuários</th>
                      <th className="px-4 py-3">Novos fornecedores</th>
                      <th className="px-4 py-3">Ticket médio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthly.map((d) => (
                      <tr key={d.month} className="border-b hover:bg-gray-50" data-testid="month-row">
                        <td className="px-4 py-3 font-medium text-gray-900">{d.month}</td>
                        <td className="px-4 py-3 text-gray-700">{brl(d.revenue)}</td>
                        <td className="px-4 py-3 text-gray-700">{d.orders}</td>
                        <td className="px-4 py-3 text-gray-700">{d.newUsers}</td>
                        <td className="px-4 py-3 text-gray-700">{d.newProviders}</td>
                        <td className="px-4 py-3 text-gray-700">{d.orders > 0 && d.revenue > 0 ? brl(d.revenue / d.orders) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
