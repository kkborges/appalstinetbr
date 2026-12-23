"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/modal";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";

interface Plan {
  id: string; name: string; slug: string; description: string | null; price: number; isActive: boolean;
  maxProducts: number; maxCategories: number; maxPhotosPerProduct: number; maxFeaturedProducts: number; maxCampaignsPerMonth: number;
  maxOrdersPerMonth: number; commissionPercent: number; extraOrderFee: number;
  hasEcommerce: boolean; hasCampaigns: boolean; hasAdvancedReports: boolean; _count: { subscriptions: number };
}

function PlanCard({ plan, onSaved }: { plan: Plan; onSaved: () => void }) {
  const { toast } = useToast();
  const [p, setP] = useState(plan);
  const [saving, setSaving] = useState(false);
  const num = (k: keyof Plan, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <Input type="number" min={0} value={p[k] as number} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setP({ ...p, [k]: Number(e.target.value) })} />
    </Field>
  );
  const chk = (k: keyof Plan, label: string) => (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" className="rounded" checked={p[k] as boolean} onChange={(e) => setP({ ...p, [k]: e.target.checked })} />
      {label}
    </label>
  );
  const save = async () => {
    setSaving(true);
    try {
      const { id, name, slug, _count, ...body } = p;
      await api(`/api/admin/plans/${id}`, { method: "PATCH", body });
      toast({ title: `Plano ${name} salvo` });
      onSaved();
    } catch (e) {
      toast({ title: "Não foi possível salvar", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-blue-600" />
          <CardTitle>{plan.name}</CardTitle>
          <span className="text-xs text-gray-500">{plan._count.subscriptions} fornecedor(es)</span>
          {!p.isActive && <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs">inativo</span>}
        </div>
        <CardDescription>0 em um limite = ilimitado. Mudanças valem na hora para todos os fornecedores deste plano.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Preço mensal (R$)">
            <Input type="number" min={0} step="0.01" disabled={plan.slug === "free"} value={p.price} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setP({ ...p, price: Number(e.target.value) })} />
          </Field>
          {num("maxProducts", "Produtos/serviços")}
          {num("maxPhotosPerProduct", "Fotos por produto")}
          {num("maxFeaturedProducts", "Produtos em destaque", "0 = não inclui destaques")}
          {num("maxCategories", "Categorias")}
          {num("maxCampaignsPerMonth", "Campanhas por mês")}
          {num("maxOrdersPerMonth", "Pedidos por mês pelo app", "0 = ilimitado")}
          <Field label="Comissão sobre pagamento online (%)" hint="Retida pela plataforma de cada pagamento online. 0 = usa a comissão global das Integrações.">
            <Input type="number" min={0} max={50} step="0.1" value={p.commissionPercent} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setP({ ...p, commissionPercent: Number(e.target.value) })} />
          </Field>
          <Field label="Taxa por pedido acima do limite (R$)" hint="Cobrada só em pedido pago online. 0 = bloqueia novos pedidos ao atingir o limite.">
            <Input type="number" min={0} step="0.01" value={p.extraOrderFee} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setP({ ...p, extraOrderFee: Number(e.target.value) })} />
          </Field>
        </div>
        <div className="flex flex-wrap gap-6">
          {chk("hasEcommerce", "Recebe pedidos pelo app")}
          {chk("hasCampaigns", "Campanhas")}
          {chk("hasAdvancedReports", "Relatórios avançados")}
          {plan.slug !== "free" && chk("isActive", "Disponível para contratação")}
        </div>
        <Button onClick={save} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar plano</Button>
      </CardContent>
    </Card>
  );
}

export default function PlansPage() {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setPlans((await api<{ plans: Plan[] }>("/api/admin/plans")).plans);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Planos</h1>
        <p className="mt-1 text-gray-600">Preços e limites de cada plano. O período de teste fica em Configurações. “Categorias” é informativo por enquanto (ainda não é cobrado).</p>
      </div>
      {error && <p className="text-red-600">{error}</p>}
      {!plans ? <div className="flex justify-center p-16"><Loader2 className="h-6 w-6 animate-spin" /></div> : <div className="space-y-6">{plans.map((pl) => <PlanCard key={pl.id} plan={pl} onSaved={load} />)}</div>}
    </div>
  );
}
