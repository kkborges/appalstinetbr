"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Field } from "@/components/ui/modal";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";
import type { Settings } from "@/lib/settings-defaults";
import { Save, Globe, SlidersHorizontal, Mail, Database, Lock, Loader2 } from "lucide-react";
import Link from "next/link";

function Toggle({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border p-3 hover:bg-gray-50">
      <div>
        <div className="font-medium">{label}</div>
        <div className="text-sm text-gray-500">{description}</div>
      </div>
      <input type="checkbox" role="switch" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 rounded" />
    </label>
  );
}

function SoonCard({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <Card className="opacity-70">
      <CardHeader>
        <div className="flex items-center gap-2">
          {icon}
          <CardTitle>{title}</CardTitle>
          <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-700">Em breve</span>
        </div>
        <CardDescription>{text}</CardDescription>
      </CardHeader>
    </Card>
  );
}

export default function SettingsPage() {
  const { toast } = useToast();
  const [form, setForm] = useState<Settings | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const [pwd, setPwd] = useState({ currentPassword: "", newPassword: "", confirm: "" });

  const load = useCallback(async () => {
    try {
      const d = await api<{ settings: Settings; updatedAt: string | null }>("/api/admin/settings");
      setForm(d.settings);
      setUpdatedAt(d.updatedAt);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const save = async (section: string, keys: (keyof Settings)[], ok: string) => {
    if (!form) return;
    setSaving(section);
    try {
      const body = Object.fromEntries(keys.map((k) => [k, form[k]]));
      await api("/api/admin/settings", { method: "PUT", body });
      toast({ title: ok });
      await load();
    } catch (err) {
      toast({ title: "Não foi possível salvar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(null);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwd.newPassword !== pwd.confirm) {
      toast({ title: "As senhas não conferem", description: "Digite a mesma nova senha nos dois campos.", variant: "destructive" });
      return;
    }
    setSaving("password");
    try {
      await api("/api/account/password", { method: "POST", body: { currentPassword: pwd.currentPassword, newPassword: pwd.newPassword } });
      toast({ title: "Senha alterada com sucesso" });
      setPwd({ currentPassword: "", newPassword: "", confirm: "" });
    } catch (err) {
      toast({ title: "Não foi possível alterar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(null);
    }
  };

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
  if (!form) {
    return (
      <div className="flex justify-center p-16 text-gray-500">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setForm({ ...form, [k]: v });
  const SaveBtn = ({ section, keys, label }: { section: string; keys: (keyof Settings)[]; label: string }) => (
    <div className="flex justify-end">
      <Button disabled={saving !== null} onClick={() => save(section, keys, label)}>
        {saving === section ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
        Salvar
      </Button>
    </div>
  );

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Configurações do Sistema</h1>
        <p className="mt-1 text-gray-600">
          Cada opção abaixo é aplicada de verdade pelo sistema.
          {updatedAt && <span className="ml-2 text-xs text-gray-400">Última alteração: {new Date(updatedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span>}
        </p>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Globe className="h-5 w-5 text-blue-600" />
              <CardTitle>Identidade e contato</CardTitle>
            </div>
            <CardDescription>Aparecem no cabeçalho e rodapé do site</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Field label="Nome do site">
                <Input value={form.siteName} maxLength={60} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("siteName", e.target.value)} />
              </Field>
              <Field label="Email de suporte">
                <Input type="email" value={form.supportEmail} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("supportEmail", e.target.value)} placeholder="suporte@seusite.com" />
              </Field>
              <Field label="Telefone de suporte">
                <Input value={form.supportPhone} maxLength={30} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("supportPhone", e.target.value)} placeholder="(11) 3000-0000" />
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Cidade do lançamento" hint="Aparece na página de apresentação para fornecedores">
                <Input value={form.launchCity} maxLength={60} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("launchCity", e.target.value)} />
              </Field>
              <Field label="Bairro do lançamento" hint="Deixe vazio para falar da cidade toda">
                <Input value={form.launchNeighborhood} maxLength={60} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("launchNeighborhood", e.target.value)} />
              </Field>
            </div>
            <SaveBtn section="identity" keys={["siteName", "supportEmail", "supportPhone", "launchCity", "launchNeighborhood"]} label="Identidade salva" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-5 w-5 text-blue-600" />
              <CardTitle>Operação da plataforma</CardTitle>
            </div>
            <CardDescription>Controles que valem imediatamente para todos os usuários</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Toggle label="Permitir novos cadastros" description="Desligue para impedir novas contas de clientes e fornecedores" checked={form.allowRegistration} onChange={(v) => set("allowRegistration", v)} />
            <Toggle label="Aceitar novos pedidos" description="Desligue para pausar a criação de pedidos (os em andamento continuam normalmente)" checked={form.ordersEnabled} onChange={(v) => set("ordersEnabled", v)} />
            <Field label="Raio de busca padrão (km)" hint="Distância usada na busca de fornecedores quando o cliente não escolhe outra (1 a 50)">
              <Input type="number" min={1} max={50} step={1} className="max-w-[160px]" value={form.defaultSearchRadiusKm} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("defaultSearchRadiusKm", Number(e.target.value))} />
            </Field>
            <SaveBtn section="ops" keys={["allowRegistration", "ordersEnabled", "defaultSearchRadiusKm"]} label="Operação salva" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-5 w-5 text-blue-600" />
              <CardTitle>Vendedores parceiros — comissão padrão</CardTitle>
            </div>
            <CardDescription>
              Valem para todos os vendedores, a não ser que um vendedor tenha condições próprias (em <Link href="/admin/sellers" className="text-blue-600 underline">Vendedores</Link>). A comissão é gerada para conferência; o pagamento ao vendedor é feito por você.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Bônus por fornecedor ativado (R$)" hint="Pago uma vez, quando o fornecedor indicado cadastra o mínimo de produtos. 0 desliga.">
                <Input type="number" min={0} step="0.01" className="max-w-[180px]" value={form.sellerActivationBounty} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("sellerActivationBounty", Number(e.target.value))} />
              </Field>
              <Field label="Produtos para considerar “ativado”">
                <Input type="number" min={1} max={50} step={1} className="max-w-[180px]" value={form.sellerActivationProducts} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("sellerActivationProducts", Number(e.target.value))} />
              </Field>
              <Field label="Comissão sobre mensalidades (%)" hint="Sobre cada mensalidade paga pelo fornecedor indicado. 0 desliga.">
                <Input type="number" min={0} max={50} step="0.5" className="max-w-[180px]" value={form.sellerCommissionPercent} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("sellerCommissionPercent", Number(e.target.value))} />
              </Field>
              <Field label="Por quantos meses" hint="Contados a partir da primeira mensalidade paga.">
                <Input type="number" min={0} max={36} step={1} className="max-w-[180px]" value={form.sellerCommissionMonths} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("sellerCommissionMonths", Number(e.target.value))} />
              </Field>
            </div>
            <SaveBtn section="sellers" keys={["sellerActivationBounty", "sellerActivationProducts", "sellerCommissionPercent", "sellerCommissionMonths"]} label="Comissão salva" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-5 w-5 text-blue-600" />
              <CardTitle>Período de teste dos fornecedores</CardTitle>
            </div>
            <CardDescription>
              Todo fornecedor novo ganha este teste com os recursos do plano escolhido. No fim, a conta volta sozinha ao plano Gratuito (sem cobrança). Limites e preços de cada plano ficam em{" "}
              <Link href="/admin/plans" className="text-blue-600 underline">Planos</Link>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Dias de teste" hint="0 desliga o teste (o fornecedor começa no Gratuito). Vale só para novos cadastros.">
                <Input type="number" min={0} max={365} step={1} className="max-w-[160px]" value={form.trialDays} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("trialDays", Number(e.target.value))} />
              </Field>
              <Field label="Plano liberado no teste">
                <select className="w-full rounded-md border border-gray-300 px-3 py-2" value={form.trialPlanSlug} onChange={(e) => set("trialPlanSlug", e.target.value)}>
                  {[["basic", "Básico"], ["professional", "Profissional"], ["premium", "Premium"]].map(([v, l]) => (
                    <option key={v} value={v}>{l}</option>
                  ))}
                </select>
              </Field>
              <Field label="Dias do teste sem comissão" hint="Nos primeiros dias o pagamento online não paga comissão. Depois, vale a comissão abaixo até o fim do teste.">
                <Input type="number" min={0} max={365} step={1} className="max-w-[160px]" value={form.trialCommissionFreeDays} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("trialCommissionFreeDays", Number(e.target.value))} />
              </Field>
              <Field label="Comissão no teste, depois desses dias (%)" hint="Só incide sobre pagamento online. Sem mensalidade durante o teste.">
                <Input type="number" min={0} max={50} step={0.1} className="max-w-[160px]" value={form.trialCommissionPercent} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("trialCommissionPercent", Number(e.target.value))} />
              </Field>
            </div>
            <SaveBtn section="trial" keys={["trialDays", "trialPlanSlug", "trialCommissionFreeDays", "trialCommissionPercent"]} label="Teste salvo" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-blue-600" />
              <CardTitle>Segurança da sua conta</CardTitle>
            </div>
            <CardDescription>Troque a senha inicial definida na instalação por uma só sua</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={changePassword} className="max-w-md space-y-4">
              <Field label="Senha atual">
                <Input required type="password" autoComplete="current-password" value={pwd.currentPassword} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPwd({ ...pwd, currentPassword: e.target.value })} />
              </Field>
              <Field label="Nova senha" hint="Mínimo de 6 caracteres">
                <Input required type="password" minLength={6} autoComplete="new-password" value={pwd.newPassword} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPwd({ ...pwd, newPassword: e.target.value })} />
              </Field>
              <Field label="Confirmar nova senha">
                <Input required type="password" minLength={6} autoComplete="new-password" value={pwd.confirm} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPwd({ ...pwd, confirm: e.target.value })} />
              </Field>
              <Button type="submit" disabled={saving !== null}>
                {saving === "password" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                Alterar senha
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-blue-600" />
              <CardTitle>E-mail, pagamentos e imagens</CardTitle>
            </div>
            <CardDescription>
              Servidor SMTP (recuperação de senha e avisos por e-mail), gateway de pagamento e Cloudinary ficam em{" "}
              <Link href="/admin/integrations" className="text-blue-600 underline">Integrações</Link>.
            </CardDescription>
          </CardHeader>
        </Card>
        <SoonCard icon={<Database className="h-5 w-5 text-gray-500" />} title="Backup e manutenção" text="Faça o backup do PostgreSQL direto no servidor (pg_dump) até este recurso existir na plataforma." />
      </div>
    </div>
  );
}
