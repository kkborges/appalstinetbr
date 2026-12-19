"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Modal } from "@/components/ui/modal";
import { PhoneInput } from "@/components/ui/masked-inputs";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";
import { brl } from "@/lib/orders";

interface Seller {
  id: string; name: string; email: string; phone: string | null; isActive: boolean; createdAt: string;
  profile: { code: string; isActive: boolean; commissionPercent: number | null; activationBounty: number | null; pixKey: string | null; notes: string | null } | null;
  stats: { visits: number; registered: number; activated: number; paying: number; pending: number; approved: number; paid: number };
}
interface Commission {
  id: string; type: "ACTIVATION" | "SUBSCRIPTION"; status: "PENDING" | "APPROVED" | "PAID" | "CANCELLED"; amount: number; baseAmount: number | null; percent: number | null;
  note: string | null; createdAt: string; paidAt: string | null; seller: { id: string; name: string; code: string; pixKey: string | null }; provider: { id: string; name: string };
}
const ST = { PENDING: ["Em análise", "bg-yellow-100 text-yellow-800"], APPROVED: ["A pagar", "bg-blue-100 text-blue-800"], PAID: ["Pago", "bg-green-100 text-green-800"], CANCELLED: ["Cancelada", "bg-gray-200 text-gray-700"] } as const;
const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const emptyForm = { name: "", email: "", phone: "", password: "", commissionPercent: "", activationBounty: "", pixKey: "" };

export default function SellersPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<"sellers" | "commissions">("sellers");
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [comms, setComms] = useState<Commission[]>([]);
  const [filter, setFilter] = useState<"" | Commission["status"]>("PENDING");
  const [picked, setPicked] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState<Seller | null>(null);
  const [editForm, setEditForm] = useState({ commissionPercent: "", activationBounty: "", pixKey: "", notes: "" });

  const load = useCallback(async () => {
    try {
      const [s, c] = await Promise.all([
        api<{ sellers: Seller[] }>("/api/admin/sellers"),
        api<{ commissions: Commission[] }>(`/api/admin/commissions${filter ? `?status=${filter}` : ""}`),
      ]);
      setSellers(s.sellers);
      setComms(c.commissions);
      setPicked([]);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [filter]);
  useEffect(() => {
    load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await api<{ seller: { code: string } }>("/api/admin/sellers", { method: "POST", body: form });
      toast({ title: "Vendedor cadastrado", description: `Código de indicação: ${r.seller.code}. Passe o e-mail e a senha para ele entrar.` });
      setShowCreate(false);
      setForm(emptyForm);
      await load();
    } catch (err) {
      toast({ title: "Não foi possível cadastrar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (s: Seller) => {
    setEdit(s);
    setEditForm({ commissionPercent: s.profile?.commissionPercent?.toString() ?? "", activationBounty: s.profile?.activationBounty?.toString() ?? "", pixKey: s.profile?.pixKey ?? "", notes: s.profile?.notes ?? "" });
  };
  const saveEdit = async (patch?: object) => {
    if (!edit) return;
    setSaving(true);
    try {
      await api(`/api/admin/sellers/${edit.id}`, { method: "PATCH", body: patch ?? editForm });
      toast({ title: "Vendedor atualizado" });
      setEdit(null);
      await load();
    } catch (err) {
      toast({ title: "Não foi possível salvar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const act = async (status: "APPROVED" | "PAID" | "CANCELLED") => {
    if (picked.length === 0) return;
    if (status === "PAID" && !window.confirm(`Confirmar que você JÁ pagou ${picked.length} comissão(ões)? Isso avisa o vendedor.`)) return;
    try {
      const r = await api<{ updated: number; skipped: number }>("/api/admin/commissions", { method: "PATCH", body: { ids: picked, status } });
      toast({ title: `${r.updated} comissão(ões) atualizada(s)`, description: r.skipped ? `${r.skipped} ignorada(s): situação não permite esta ação.` : undefined });
      await load();
    } catch (err) {
      toast({ title: "Não foi possível atualizar", description: (err as Error).message, variant: "destructive" });
    }
  };

  const pickedTotal = comms.filter((c) => picked.includes(c.id)).reduce((s, c) => s + c.amount, 0);

  return (
    <div className="p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Vendedores parceiros</h1>
          <p className="mt-1 text-gray-600">Cadastre vendedores, acompanhe o funil de cada um e confira/pague as comissões.</p>
        </div>
        <Button onClick={() => setShowCreate(true)}><Plus className="mr-2 h-4 w-4" />Novo vendedor</Button>
      </div>

      <div className="mb-4 flex gap-2">
        {([["sellers", "Vendedores"], ["commissions", "Comissões"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-full px-4 py-1.5 text-sm ${tab === k ? "bg-blue-600 text-white" : "bg-white text-gray-700 hover:bg-gray-100"}`}>{l}</button>
        ))}
      </div>
      {error && <p className="mb-4 text-red-600">{error}</p>}
      {loading ? (
        <div className="flex justify-center p-16"><Loader2 className="h-6 w-6 animate-spin" /></div>
      ) : tab === "sellers" ? (
        <Card>
          <CardContent className="p-0">
            {sellers.length === 0 ? (
              <p className="p-10 text-center text-gray-500">Nenhum vendedor ainda. Clique em “Novo vendedor”.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-left text-gray-700"><th className="px-4 py-3">Vendedor</th><th>Código</th><th>Link</th><th>Cadast.</th><th>Ativos</th><th>Pagando</th><th>A conferir</th><th>A pagar</th><th>Pago</th><th /></tr></thead>
                  <tbody>
                    {sellers.map((s) => (
                      <tr key={s.id} className="border-b last:border-0">
                        <td className="px-4 py-3"><div className="font-medium">{s.name}{!s.isActive && <span className="ml-2 rounded bg-gray-200 px-1.5 text-xs">inativo</span>}</div><div className="text-xs text-gray-500">{s.email}</div></td>
                        <td className="font-mono text-xs">{s.profile?.code}</td>
                        <td>{s.stats.visits}</td><td>{s.stats.registered}</td><td>{s.stats.activated}</td><td>{s.stats.paying}</td>
                        <td>{brl(s.stats.pending)}</td><td>{brl(s.stats.approved)}</td><td>{brl(s.stats.paid)}</td>
                        <td><Button size="sm" variant="ghost" onClick={() => openEdit(s)}>Editar</Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <select aria-label="Situação" className="rounded-md border border-gray-300 px-3 py-2" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
              <option value="">Todas</option>
              {Object.entries(ST).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
            </select>
            <Button size="sm" variant="outline" disabled={!picked.length} onClick={() => act("APPROVED")}>Aprovar</Button>
            <Button size="sm" variant="outline" disabled={!picked.length} onClick={() => act("PAID")}>Marcar como pagas</Button>
            <Button size="sm" variant="outline" className="text-red-600" disabled={!picked.length} onClick={() => act("CANCELLED")}>Cancelar</Button>
            {picked.length > 0 && <span className="text-sm text-gray-600">{picked.length} selecionada(s): {brl(pickedTotal)}</span>}
            <a className="ml-auto" href={`/api/admin/commissions?format=csv${filter ? `&status=${filter}` : ""}`}><Button size="sm" variant="outline"><Download className="mr-2 h-4 w-4" />Baixar planilha</Button></a>
          </div>
          <Card>
            <CardContent className="p-0">
              {comms.length === 0 ? (
                <p className="p-10 text-center text-gray-500">Nenhuma comissão neste filtro.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b text-left text-gray-700"><th className="px-4 py-3" /><th>Data</th><th>Vendedor</th><th>Fornecedor</th><th>Tipo</th><th>Valor</th><th>Situação</th><th>PIX do vendedor</th></tr></thead>
                    <tbody>
                      {comms.map((c) => (
                        <tr key={c.id} className="border-b last:border-0" data-testid="commission-row">
                          <td className="px-4 py-3"><input type="checkbox" aria-label="Selecionar" checked={picked.includes(c.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((x) => x !== c.id))} /></td>
                          <td>{day(c.createdAt)}</td><td>{c.seller.name}</td><td>{c.provider.name}</td>
                          <td>{c.type === "ACTIVATION" ? "Ativação" : `Mensalidade${c.baseAmount ? ` (${brl(c.baseAmount)} × ${c.percent}%)` : ""}`}</td>
                          <td className="font-medium">{brl(c.amount)}</td>
                          <td><span className={`rounded-full px-2 py-0.5 text-xs ${ST[c.status][1]}`}>{ST[c.status][0]}</span></td>
                          <td className="text-xs">{c.seller.pixKey ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <Modal open={showCreate} onClose={() => !saving && setShowCreate(false)} title="Novo vendedor parceiro">
        <form onSubmit={create} className="space-y-3">
          <Field label="Nome"><Input required minLength={3} value={form.name} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="E-mail (para entrar)"><Input required type="email" value={form.email} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Telefone"><PhoneInput value={form.phone} onValue={(v) => setForm((f) => ({ ...f, phone: v }))} /></Field>
          <Field label="Senha inicial" hint="Mínimo 6 caracteres. Peça para ele trocar depois."><Input required type="password" minLength={6} autoComplete="new-password" value={form.password} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, password: e.target.value })} /></Field>
          <Field label="Chave PIX para receber (opcional)"><Input value={form.pixKey} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, pixKey: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Comissão própria (%)" hint="Vazio = padrão"><Input type="number" min={0} max={50} step="0.5" value={form.commissionPercent} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, commissionPercent: e.target.value })} /></Field>
            <Field label="Bônus próprio (R$)" hint="Vazio = padrão"><Input type="number" min={0} step="0.01" value={form.activationBounty} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, activationBounty: e.target.value })} /></Field>
          </div>
          <Button type="submit" className="w-full" disabled={saving}>{saving ? "Salvando…" : "Cadastrar vendedor"}</Button>
        </form>
      </Modal>

      <Modal open={!!edit} onClose={() => !saving && setEdit(null)} title={edit ? `Vendedor — ${edit.name}` : ""}>
        {edit && (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">Código: <strong className="font-mono">{edit.profile?.code}</strong> · {edit.email}</p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Comissão própria (%)" hint="Vazio = padrão"><Input type="number" min={0} max={50} step="0.5" value={editForm.commissionPercent} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEditForm({ ...editForm, commissionPercent: e.target.value })} /></Field>
              <Field label="Bônus próprio (R$)" hint="Vazio = padrão"><Input type="number" min={0} step="0.01" value={editForm.activationBounty} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEditForm({ ...editForm, activationBounty: e.target.value })} /></Field>
            </div>
            <Field label="Chave PIX"><Input value={editForm.pixKey} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEditForm({ ...editForm, pixKey: e.target.value })} /></Field>
            <Field label="Observações (só admin)"><textarea className="min-h-[70px] w-full rounded-md border border-gray-300 px-3 py-2" value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} /></Field>
            <div className="flex flex-wrap gap-2">
              <Button disabled={saving} onClick={() => saveEdit()}>Salvar</Button>
              <Button variant="outline" disabled={saving} className={edit.isActive ? "text-red-600" : "text-green-700"} onClick={() => saveEdit({ isActive: !edit.isActive })}>
                {edit.isActive ? "Desativar vendedor" : "Reativar vendedor"}
              </Button>
            </div>
            <p className="text-xs text-gray-500">Mudar condições vale para comissões futuras. As já geradas não mudam.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
