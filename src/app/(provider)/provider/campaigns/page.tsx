"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal, Field } from "@/components/ui/modal";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";
import { Plus, Search, Calendar, DollarSign, TrendingUp, Eye, Edit, Trash2, PlayCircle, PauseCircle, Loader2 } from "lucide-react";

interface Campaign {
  id: string;
  name: string;
  description: string | null;
  budget: number | null;
  spent: number;
  targetRadius: number;
  isActive: boolean;
  impressions: number;
  clicks: number;
  conversions: number;
  startDate: string;
  endDate: string;
}

type Status = "active" | "paused" | "scheduled" | "completed";
const STATUS = {
  active: { label: "Ativa", color: "bg-green-100 text-green-800" },
  paused: { label: "Pausada", color: "bg-yellow-100 text-yellow-800" },
  scheduled: { label: "Agendada", color: "bg-blue-100 text-blue-800" },
  completed: { label: "Concluída", color: "bg-gray-100 text-gray-800" },
} as const;

const dayOf = (iso: string) => iso.slice(0, 10);
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC" });
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function statusOf(c: Campaign, today: string): Status {
  if (!c.isActive) return "paused";
  if (today > dayOf(c.endDate)) return "completed";
  if (today < dayOf(c.startDate)) return "scheduled";
  return "active";
}

const emptyForm = { name: "", description: "", startDate: "", endDate: "", budget: "", targetRadius: "2" };

export default function CampaignsPage() {
  const { toast } = useToast();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [canWrite, setCanWrite] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [modal, setModal] = useState<{ campaign: Campaign | null } | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [today, setToday] = useState("");

  useEffect(() => setToday(new Date().toISOString().slice(0, 10)), []);

  const load = useCallback(async () => {
    try {
      const data = await api<{ campaigns: Campaign[]; canWrite: boolean }>("/api/provider/campaigns");
      setCampaigns(data.campaigns);
      setCanWrite(data.canWrite);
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

  const openModal = (campaign: Campaign | null) => {
    setForm(
      campaign
        ? {
            name: campaign.name,
            description: campaign.description ?? "",
            startDate: dayOf(campaign.startDate),
            endDate: dayOf(campaign.endDate),
            budget: campaign.budget == null ? "" : String(campaign.budget),
            targetRadius: String(campaign.targetRadius),
          }
        : emptyForm
    );
    setModal({ campaign });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    setSaving(true);
    try {
      const body = {
        name: form.name,
        description: form.description || null,
        startDate: form.startDate,
        endDate: form.endDate,
        budget: form.budget === "" ? null : Number(form.budget),
        targetRadius: Number(form.targetRadius) || 2,
      };
      if (modal.campaign) {
        await api(`/api/provider/campaigns/${modal.campaign.id}`, { method: "PATCH", body });
      } else {
        await api("/api/provider/campaigns", { method: "POST", body });
      }
      toast({ title: modal.campaign ? "Campanha atualizada" : "Campanha criada" });
      setModal(null);
      await load();
    } catch (err) {
      toast({ title: "Não foi possível salvar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (c: Campaign) => {
    try {
      await api(`/api/provider/campaigns/${c.id}`, { method: "PATCH", body: { isActive: !c.isActive } });
      toast({ title: c.isActive ? "Campanha pausada" : "Campanha retomada" });
      await load();
    } catch (err) {
      toast({ title: "Não foi possível atualizar", description: (err as Error).message, variant: "destructive" });
    }
  };

  const remove = async (c: Campaign) => {
    if (!window.confirm(`Excluir a campanha "${c.name}"?`)) return;
    try {
      await api(`/api/provider/campaigns/${c.id}`, { method: "DELETE" });
      toast({ title: "Campanha removida" });
      await load();
    } catch (err) {
      toast({ title: "Não foi possível excluir", description: (err as Error).message, variant: "destructive" });
    }
  };

  const filtered = campaigns.filter(
    (c) => c.name.toLowerCase().includes(searchQuery.toLowerCase()) || (c.description ?? "").toLowerCase().includes(searchQuery.toLowerCase())
  );
  const totalBudget = campaigns.reduce((s, c) => s + (c.budget ?? 0), 0);
  const totalSpent = campaigns.reduce((s, c) => s + c.spent, 0);
  const totalClicks = campaigns.reduce((s, c) => s + c.clicks, 0);
  const totalImpr = campaigns.reduce((s, c) => s + c.impressions, 0);
  const activeCount = today ? campaigns.filter((c) => statusOf(c, today) === "active").length : 0;

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Campanhas</h1>
        <p className="mt-1 text-gray-600">Crie e gerencie campanhas de marketing para promover seus produtos</p>
      </div>

      <div className="mb-6 flex gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
          <Input
            placeholder="Buscar campanhas..."
            value={searchQuery}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        {canWrite && (
          <Button onClick={() => openModal(null)}>
            <Plus className="mr-2 h-4 w-4" />
            Nova Campanha
          </Button>
        )}
      </div>

      {!canWrite && !loading && (
        <div className="mb-6 rounded-md border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800">
          Seu perfil é somente leitura: você pode ver as campanhas, mas não alterá-las.
        </div>
      )}

      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Campanhas Ativas</CardTitle>
            <PlayCircle className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{activeCount}</div>
            <p className="text-xs text-muted-foreground">de {campaigns.length} no total</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Orçamento Total</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{brl(totalBudget)}</div>
            <p className="text-xs text-muted-foreground">Investimento planejado</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Gasto Total</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{brl(totalSpent)}</div>
            <p className="text-xs text-muted-foreground">{totalBudget > 0 ? ((totalSpent / totalBudget) * 100).toFixed(1) : "0.0"}% do orçamento</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total de Cliques</CardTitle>
            <Eye className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalClicks.toLocaleString("pt-BR")}</div>
            <p className="text-xs text-muted-foreground">{totalImpr.toLocaleString("pt-BR")} impressões</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Lista de Campanhas</CardTitle>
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
            <div className="py-12 text-center">
              <Calendar className="mx-auto h-12 w-12 text-gray-400" />
              <h3 className="mt-4 text-lg font-medium text-gray-900">Nenhuma campanha encontrada</h3>
              <p className="mt-2 text-sm text-gray-500">{canWrite ? "Crie sua primeira campanha para começar a promover seus produtos" : "Ainda não há campanhas cadastradas"}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b text-left text-sm font-medium text-gray-700">
                    <th className="px-4 py-3">Campanha</th>
                    <th className="px-4 py-3">Período</th>
                    <th className="px-4 py-3">Orçamento</th>
                    <th className="px-4 py-3">Performance</th>
                    <th className="px-4 py-3">Status</th>
                    {canWrite && <th className="px-4 py-3 text-right">Ações</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((c) => {
                    const st = STATUS[statusOf(c, today || "0000-00-00")];
                    const ctr = c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(2) : "0.00";
                    const pct = c.budget ? Math.min((c.spent / c.budget) * 100, 100) : 0;
                    return (
                      <tr key={c.id} className="border-b hover:bg-gray-50" data-testid="campaign-row">
                        <td className="px-4 py-4">
                          <div className="font-medium text-gray-900">{c.name}</div>
                          <div className="text-sm text-gray-500">{c.description}</div>
                          <div className="text-xs text-gray-400">Raio de {c.targetRadius} km</div>
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-700">
                          <div>{fmtDate(c.startDate)}</div>
                          <div className="text-gray-500">até {fmtDate(c.endDate)}</div>
                        </td>
                        <td className="px-4 py-4 text-sm">
                          <div className="font-medium text-gray-900">{brl(c.spent)}</div>
                          <div className="text-gray-500">{c.budget == null ? "sem limite" : `de ${brl(c.budget)}`}</div>
                          {c.budget != null && (
                            <div className="mt-1 h-1.5 w-full rounded-full bg-gray-200">
                              <div className="h-1.5 rounded-full bg-blue-600" style={{ width: `${pct}%` }} />
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-700">
                          <div>{c.impressions.toLocaleString("pt-BR")} impressões</div>
                          <div>{c.clicks.toLocaleString("pt-BR")} cliques</div>
                          <div className="text-gray-500">CTR: {ctr}%</div>
                        </td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${st.color}`}>{st.label}</span>
                        </td>
                        {canWrite && (
                          <td className="px-4 py-4">
                            <div className="flex justify-end gap-1">
                              <Button variant="ghost" size="sm" aria-label={c.isActive ? "Pausar campanha" : "Retomar campanha"} title={c.isActive ? "Pausar" : "Retomar"} onClick={() => toggle(c)}>
                                {c.isActive ? <PauseCircle className="h-4 w-4" /> : <PlayCircle className="h-4 w-4" />}
                              </Button>
                              <Button variant="ghost" size="sm" aria-label={`Editar ${c.name}`} onClick={() => openModal(c)}>
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="sm" className="text-red-600" aria-label={`Excluir ${c.name}`} onClick={() => remove(c)}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={!!modal} onClose={() => !saving && setModal(null)} title={modal?.campaign ? "Editar campanha" : "Criar nova campanha"} maxWidth="max-w-2xl">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Nome da campanha">
            <Input required minLength={3} value={form.name} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, name: e.target.value })} placeholder="Ex: Promoção de Páscoa" />
          </Field>
          <Field label="Descrição">
            <Input value={form.description} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, description: e.target.value })} placeholder="Objetivo da campanha" />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Data de início">
              <Input required type="date" value={form.startDate} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, startDate: e.target.value })} />
            </Field>
            <Field label="Data de término">
              <Input required type="date" min={form.startDate} value={form.endDate} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, endDate: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Orçamento (R$)" hint="Deixe em branco para sem limite">
              <Input type="number" min="0" step="0.01" value={form.budget} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, budget: e.target.value })} placeholder="500.00" />
            </Field>
            <Field label="Raio de alcance (km)">
              <Input required type="number" min="1" max="50" value={form.targetRadius} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, targetRadius: e.target.value })} />
            </Field>
          </div>
          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" className="flex-1" disabled={saving} onClick={() => setModal(null)}>
              Cancelar
            </Button>
            <Button type="submit" className="flex-1" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : modal?.campaign ? "Salvar alterações" : "Criar campanha"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
