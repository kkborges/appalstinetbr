"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal, Field } from "@/components/ui/modal";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";
import { Plus, Search, Users, UserCheck, UserX, Trash2, Crown, Loader2 } from "lucide-react";
import { PhoneInput, DocumentInput, UfInput, CepInput } from "@/components/ui/masked-inputs";

interface TeamUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  isActive: boolean;
}
interface Member {
  id: string;
  role: "OWNER" | "OPERATOR" | "VIEWER";
  user: TeamUser;
}
interface TeamResponse {
  owner: TeamUser | null;
  members: Member[];
  myRole: "OWNER" | "OPERATOR" | "VIEWER";
}

const ROLE_LABEL = { OWNER: "Proprietário", OPERATOR: "Operador", VIEWER: "Somente leitura" } as const;
const ROLE_HINT = {
  OPERATOR: "Gerencia produtos, pedidos e campanhas",
  VIEWER: "Apenas visualiza as informações",
} as const;
const emptyForm = { name: "", email: "", phone: "", password: "", role: "OPERATOR" as "OPERATOR" | "VIEWER" };

export default function ProviderUsersPage() {
  const { toast } = useToast();
  const [team, setTeam] = useState<TeamResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setTeam(await api<TeamResponse>("/api/provider/team"));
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

  const isOwner = team?.myRole === "OWNER";

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api("/api/provider/team", { method: "POST", body: { ...form, phone: form.phone || undefined } });
      toast({ title: "Membro adicionado", description: "Ele já pode entrar com o email e a senha informados." });
      setShowAdd(false);
      setForm(emptyForm);
      await load();
    } catch (err) {
      toast({ title: "Não foi possível adicionar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const patch = async (m: Member, body: Record<string, unknown>, ok: string) => {
    setBusyId(m.id);
    try {
      await api(`/api/provider/team/${m.id}`, { method: "PATCH", body });
      toast({ title: ok });
      await load();
    } catch (err) {
      toast({ title: "Não foi possível atualizar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (m: Member) => {
    if (!window.confirm(`Remover ${m.user.name} da equipe? O acesso é encerrado.`)) return;
    setBusyId(m.id);
    try {
      await api(`/api/provider/team/${m.id}`, { method: "DELETE" });
      toast({ title: "Membro removido" });
      await load();
    } catch (err) {
      toast({ title: "Não foi possível remover", description: (err as Error).message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const members = team?.members ?? [];
  const q = searchQuery.toLowerCase();
  const filteredMembers = members.filter((m) => m.user.name.toLowerCase().includes(q) || m.user.email.toLowerCase().includes(q));
  const ownerMatches = team?.owner && (team.owner.name.toLowerCase().includes(q) || team.owner.email.toLowerCase().includes(q));
  const total = members.length + (team?.owner ? 1 : 0);
  const active = members.filter((m) => m.user.isActive).length + (team?.owner?.isActive ? 1 : 0);

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Usuários</h1>
        <p className="mt-1 text-gray-600">Gerencie a equipe com acesso ao painel do seu negócio</p>
      </div>

      <div className="mb-6 flex gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
          <Input
            placeholder="Buscar por nome ou email..."
            value={searchQuery}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        {isOwner && (
          <Button onClick={() => setShowAdd(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Adicionar Usuário
          </Button>
        )}
      </div>

      {team && !isOwner && (
        <div className="mb-6 rounded-md border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800">
          Apenas o proprietário pode adicionar ou alterar membros da equipe.
        </div>
      )}

      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total de Usuários</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Ativos</CardTitle>
            <UserCheck className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{active}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Inativos</CardTitle>
            <UserX className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{total - active}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Equipe</CardTitle>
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
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b text-left text-sm font-medium text-gray-700">
                    <th className="px-4 py-3">Nome</th>
                    <th className="px-4 py-3">Telefone</th>
                    <th className="px-4 py-3">Perfil</th>
                    <th className="px-4 py-3">Status</th>
                    {isOwner && <th className="px-4 py-3 text-right">Ações</th>}
                  </tr>
                </thead>
                <tbody>
                  {ownerMatches && team?.owner && (
                    <tr className="border-b bg-blue-50/40" data-testid="team-row">
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2 font-medium text-gray-900">
                          <Crown className="h-4 w-4 text-yellow-600" />
                          {team.owner.name}
                        </div>
                        <div className="text-sm text-gray-500">{team.owner.email}</div>
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-700">{team.owner.phone || "—"}</td>
                      <td className="px-4 py-4 text-sm">{ROLE_LABEL.OWNER}</td>
                      <td className="px-4 py-4">
                        <span className="inline-flex rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800">Ativo</span>
                      </td>
                      {isOwner && <td />}
                    </tr>
                  )}
                  {filteredMembers.map((m) => (
                    <tr key={m.id} className="border-b hover:bg-gray-50" data-testid="team-row">
                      <td className="px-4 py-4">
                        <div className="font-medium text-gray-900">{m.user.name}</div>
                        <div className="text-sm text-gray-500">{m.user.email}</div>
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-700">{m.user.phone || "—"}</td>
                      <td className="px-4 py-4">
                        {isOwner ? (
                          <select
                            aria-label={`Perfil de ${m.user.name}`}
                            value={m.role}
                            disabled={busyId === m.id}
                            onChange={(e) => patch(m, { role: e.target.value }, "Perfil atualizado")}
                            className="rounded-md border border-gray-300 px-2 py-1 text-sm"
                          >
                            <option value="OPERATOR">{ROLE_LABEL.OPERATOR}</option>
                            <option value="VIEWER">{ROLE_LABEL.VIEWER}</option>
                          </select>
                        ) : (
                          <span className="text-sm">{ROLE_LABEL[m.role]}</span>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${m.user.isActive ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
                          {m.user.isActive ? "Ativo" : "Inativo"}
                        </span>
                      </td>
                      {isOwner && (
                        <td className="px-4 py-4">
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="sm" disabled={busyId === m.id} onClick={() => patch(m, { isActive: !m.user.isActive }, m.user.isActive ? "Acesso desativado" : "Acesso reativado")}>
                              {m.user.isActive ? "Desativar" : "Reativar"}
                            </Button>
                            <Button variant="ghost" size="sm" className="text-red-600" disabled={busyId === m.id} aria-label={`Remover ${m.user.name}`} onClick={() => remove(m)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                  {!ownerMatches && filteredMembers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-gray-500">
                        Nenhum usuário encontrado
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={showAdd} onClose={() => !saving && setShowAdd(false)} title="Adicionar usuário à equipe">
        <form onSubmit={add} className="space-y-4">
          <Field label="Nome">
            <Input required minLength={3} value={form.name} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Email">
            <Input required type="email" value={form.email} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Telefone (opcional)">
            <PhoneInput value={form.phone} onValue={(v) => setForm((f) => ({ ...f, phone: v }))} />
          </Field>
          <Field label="Senha inicial" hint="Mínimo de 6 caracteres. Informe à pessoa para ela trocar depois.">
            <Input required type="password" minLength={6} value={form.password} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, password: e.target.value })} />
          </Field>
          <Field label="Perfil de acesso" hint={ROLE_HINT[form.role]}>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as "OPERATOR" | "VIEWER" })} className="w-full rounded-md border border-gray-300 px-3 py-2">
              <option value="OPERATOR">{ROLE_LABEL.OPERATOR}</option>
              <option value="VIEWER">{ROLE_LABEL.VIEWER}</option>
            </select>
          </Field>
          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" className="flex-1" disabled={saving} onClick={() => setShowAdd(false)}>
              Cancelar
            </Button>
            <Button type="submit" className="flex-1" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Adicionar"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
