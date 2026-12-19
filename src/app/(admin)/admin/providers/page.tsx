"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";
import { Search, Store, CheckCircle, Eye, Ban, BadgeCheck, Loader2 } from "lucide-react";

interface Provider {
  id: string;
  legalName: string;
  tradeName: string | null;
  document: string;
  phone: string;
  city: string;
  state: string;
  street: string;
  number: string;
  isVerified: boolean;
  verificationDate: string | null;
  createdAt: string;
  user: { id: string; name: string; email: string; isActive: boolean };
  categories: { category: { id: string; name: string; icon: string | null } }[];
  sellerId: string | null;
  subscription: { status: string; endDate: string | null; plan: { name: string; slug: string } } | null;
  _count: { products: number; orders: number; reviews: number };
}

type Status = "pending" | "verified" | "inactive";
const statusOf = (p: Provider): Status => (!p.user.isActive ? "inactive" : p.isVerified ? "verified" : "pending");
const STATUS = {
  pending: { label: "Aguardando verificação", color: "bg-yellow-100 text-yellow-800" },
  verified: { label: "Verificado", color: "bg-green-100 text-green-800" },
  inactive: { label: "Desativado", color: "bg-gray-200 text-gray-700" },
} as const;

export default function ProvidersPage() {
  const { toast } = useToast();
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState<Status | "all">("all");
  const [selected, setSelected] = useState<Provider | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [plans, setPlans] = useState<{ slug: string; name: string; price: number }[]>([]);
  const [planSlug, setPlanSlug] = useState("free");
  const [trialDays, setTrialDays] = useState(0);
  const [savingPlan, setSavingPlan] = useState(false);
  const [sellers, setSellers] = useState<{ id: string; name: string; code: string }[]>([]);
  const [sellerId, setSellerId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const saveSeller = async () => {
    if (!selected) return;
    try {
      await api(`/api/admin/providers/${selected.id}/seller`, { method: "PUT", body: { sellerId: sellerId || null } });
      toast({ title: "Vendedor atualizado" });
      await load();
    } catch (e) {
      toast({ title: "Não foi possível alterar", description: (e as Error).message, variant: "destructive" });
    }
  };
  const registerPayment = async () => {
    if (!selected) return;
    try {
      const r = await api<{ commission: number }>(`/api/admin/providers/${selected.id}/payment`, { method: "POST", body: { amount: Number(payAmount.replace(",", ".")) } });
      toast({ title: r.commission > 0 ? `Comissão gerada: R$ ${r.commission.toFixed(2).replace(".", ",")}` : "Nenhuma comissão gerada (fora do prazo ou comissão zerada)" });
      setPayAmount("");
    } catch (e) {
      toast({ title: "Não foi possível registrar", description: (e as Error).message, variant: "destructive" });
    }
  };
  useEffect(() => {
    if (!selected) return;
    setPlanSlug(selected.subscription?.plan.slug ?? "free");
    setSellerId(selected.sellerId ?? "");
    api<{ sellers: { id: string; name: string; profile: { code: string } | null }[] }>("/api/admin/sellers").then((d) => setSellers(d.sellers.map((s) => ({ id: s.id, name: s.name, code: s.profile?.code ?? "" })))).catch(() => {});
    setTrialDays(0);
    if (plans.length === 0) api<{ plans: { slug: string; name: string; price: number }[] }>("/api/admin/plans").then((d) => setPlans(d.plans)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);
  const assignPlan = async () => {
    if (!selected) return;
    setSavingPlan(true);
    try {
      await api(`/api/admin/providers/${selected.id}/subscription`, { method: "PUT", body: { planSlug, trialDays } });
      toast({ title: "Plano atualizado" });
      setSelected(null);
      await load();
    } catch (e) {
      toast({ title: "Não foi possível alterar o plano", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSavingPlan(false);
    }
  };

  const load = useCallback(async () => {
    try {
      const data = await api<{ providers: Provider[] }>("/api/admin/providers");
      setProviders(data.providers);
      setLoadError("");
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const update = async (p: Provider, body: { isVerified?: boolean; isActive?: boolean }, okMessage: string) => {
    if (body.isActive === false && !window.confirm(`Desativar "${p.tradeName || p.legalName}"? O proprietário e a equipe perdem o acesso até a reativação.`)) return;
    setBusyId(p.id);
    try {
      await api(`/api/admin/providers/${p.id}`, { method: "PATCH", body });
      toast({ title: okMessage });
      await load();
      setSelected(null);
    } catch (err) {
      toast({ title: "Não foi possível atualizar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const filtered = providers.filter((p) => {
    const q = searchQuery.toLowerCase();
    const matches =
      (p.tradeName ?? "").toLowerCase().includes(q) ||
      p.legalName.toLowerCase().includes(q) ||
      p.document.includes(searchQuery) ||
      p.user.email.toLowerCase().includes(q);
    return matches && (filterStatus === "all" || statusOf(p) === filterStatus);
  });

  const count = (s: Status) => providers.filter((p) => statusOf(p) === s).length;

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Gerenciamento de Fornecedores</h1>
        <p className="mt-1 text-gray-600">Verifique cadastros, ative ou desative fornecedores e acompanhe a atividade</p>
      </div>

      <div className="mb-6 flex gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
          <Input
            placeholder="Buscar por nome, documento ou email..."
            value={searchQuery}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <select
          aria-label="Filtrar por status"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as Status | "all")}
          className="rounded-md border border-gray-300 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="all">Todos os status</option>
          <option value="pending">Aguardando verificação</option>
          <option value="verified">Verificados</option>
          <option value="inactive">Desativados</option>
        </select>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-4">
        {[
          { t: "Total", v: providers.length, icon: <Store className="h-4 w-4 text-blue-600" />, c: "" },
          { t: "Verificados", v: count("verified"), icon: <CheckCircle className="h-4 w-4 text-green-600" />, c: "text-green-600" },
          { t: "Aguardando", v: count("pending"), icon: <Eye className="h-4 w-4 text-yellow-600" />, c: "text-yellow-600" },
          { t: "Desativados", v: count("inactive"), icon: <Ban className="h-4 w-4 text-gray-600" />, c: "text-gray-600" },
        ].map((s) => (
          <Card key={s.t}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{s.t}</CardTitle>
              {s.icon}
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${s.c}`}>{s.v}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Lista de Fornecedores</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-12 text-gray-500">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : loadError ? (
            <div className="py-10 text-center">
              <p className="mb-4 text-red-600">{loadError}</p>
              <Button variant="outline" onClick={load}>
                Tentar novamente
              </Button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-gray-500">
              <Store className="mx-auto mb-3 h-12 w-12 text-gray-400" />
              Nenhum fornecedor encontrado
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b text-left text-sm font-medium text-gray-700">
                    <th className="px-4 py-3">Fornecedor</th>
                    <th className="px-4 py-3">Documento</th>
                    <th className="px-4 py-3">Categorias</th>
                    <th className="px-4 py-3">Cidade</th>
                    <th className="px-4 py-3">Atividade</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => {
                    const st = statusOf(p);
                    const busy = busyId === p.id;
                    return (
                      <tr key={p.id} className="border-b hover:bg-gray-50" data-testid="provider-row">
                        <td className="px-4 py-4">
                          <div className="font-medium text-gray-900">{p.tradeName || p.legalName}</div>
                          <div className="text-sm text-gray-500">{p.user.email}</div>
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-700">{p.document}</td>
                        <td className="px-4 py-4 text-sm">
                          {p.categories.length ? p.categories.map((c) => c.category.name).join(", ") : <span className="text-gray-400">—</span>}
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-700">
                          {p.city}/{p.state}
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-700">
                          <div>{p._count.products} produtos</div>
                          <div className="text-gray-500">{p._count.orders} pedidos</div>
                        </td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS[st].color}`}>{STATUS[st].label}</span>
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex justify-end gap-1">
                            {st === "pending" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                className="text-green-600 hover:bg-green-50"
                                onClick={() => update(p, { isVerified: true }, "Fornecedor verificado")}
                              >
                                <BadgeCheck className="mr-1 h-4 w-4" />
                                Verificar
                              </Button>
                            )}
                            {st === "verified" && (
                              <Button size="sm" variant="ghost" disabled={busy} onClick={() => update(p, { isVerified: false }, "Verificação revogada")}>
                                Revogar
                              </Button>
                            )}
                            {st === "inactive" ? (
                              <Button size="sm" variant="ghost" disabled={busy} className="text-green-600" onClick={() => update(p, { isActive: true }, "Fornecedor reativado")}>
                                Reativar
                              </Button>
                            ) : (
                              <Button size="sm" variant="ghost" disabled={busy} className="text-red-600" onClick={() => update(p, { isActive: false }, "Fornecedor desativado")}>
                                <Ban className="mr-1 h-4 w-4" />
                                Desativar
                              </Button>
                            )}
                            <Button size="sm" variant="ghost" aria-label={`Detalhes de ${p.tradeName || p.legalName}`} onClick={() => setSelected(p)}>
                              <Eye className="h-4 w-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={!!selected} onClose={() => setSelected(null)} title="Detalhes do fornecedor" maxWidth="max-w-2xl">
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-4">
              {[
                ["Nome fantasia", selected.tradeName || "—"],
                ["Razão social", selected.legalName],
                ["Documento", selected.document],
                ["Responsável", `${selected.user.name} (${selected.user.email})`],
                ["Telefone", selected.phone],
                ["Plano", selected.subscription ? `${selected.subscription.plan.name}${selected.subscription.status === "TRIAL" ? ` (teste até ${selected.subscription.endDate ? new Date(selected.subscription.endDate).toLocaleDateString("pt-BR") : "—"})` : ""}` : "Sem plano"],
                ["Endereço", `${selected.street}, ${selected.number} — ${selected.city}/${selected.state}`],
                ["Cadastro", new Date(selected.createdAt).toLocaleDateString("pt-BR", { timeZone: "UTC" })],
              ].map(([k, v]) => (
                <div key={k}>
                  <div className="font-medium text-gray-700">{k}</div>
                  <div className="mt-1 text-gray-900">{v}</div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-4 border-t pt-4">
              {[
                ["Produtos", selected._count.products],
                ["Pedidos", selected._count.orders],
                ["Avaliações", selected._count.reviews],
              ].map(([k, v]) => (
                <div key={String(k)} className="rounded-lg bg-gray-50 p-3">
                  <div className="text-gray-600">{k}</div>
                  <div className="text-2xl font-bold text-gray-900">{v}</div>
                </div>
              ))}
            </div>
            <div className="space-y-2 rounded-lg border p-3">
              <div className="font-medium text-gray-700">Alterar plano (venda direta, cortesia ou extensão de teste)</div>
              <div className="flex flex-wrap items-end gap-2">
                <select aria-label="Plano" className="rounded-md border border-gray-300 px-3 py-2" value={planSlug} onChange={(e) => setPlanSlug(e.target.value)}>
                  {plans.map((p) => (
                    <option key={p.slug} value={p.slug}>{p.name} — R$ {p.price.toFixed(2).replace(".", ",")}</option>
                  ))}
                </select>
                <label className="text-xs text-gray-600">
                  Dias de teste (0 = sem prazo)
                  <Input type="number" min={0} max={365} className="mt-1 w-28" value={trialDays} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTrialDays(Number(e.target.value))} />
                </label>
                <Button disabled={savingPlan} onClick={assignPlan}>{savingPlan ? "Salvando…" : "Aplicar"}</Button>
              </div>
            </div>
            <div className="space-y-2 rounded-lg border p-3">
              <div className="font-medium text-gray-700">Vendedor parceiro</div>
              <div className="flex flex-wrap items-end gap-2">
                <select aria-label="Vendedor" className="rounded-md border border-gray-300 px-3 py-2" value={sellerId} onChange={(e) => setSellerId(e.target.value)}>
                  <option value="">Nenhum</option>
                  {sellers.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}
                </select>
                <Button variant="outline" onClick={saveSeller}>Salvar vendedor</Button>
              </div>
              {selected.sellerId && (
                <div className="flex flex-wrap items-end gap-2 border-t pt-2">
                  <label className="text-xs text-gray-600">Mensalidade recebida fora do Stripe (R$)
                    <Input className="mt-1 w-32" inputMode="decimal" placeholder="149,90" value={payAmount} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPayAmount(e.target.value)} />
                  </label>
                  <Button variant="outline" disabled={!payAmount} onClick={registerPayment}>Gerar comissão</Button>
                </div>
              )}
            </div>
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setSelected(null)}>
                Fechar
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
