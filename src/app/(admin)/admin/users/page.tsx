"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal, Field } from "@/components/ui/modal";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";
import { Search, Users, Shield, Store, User, Ban, CheckCircle, Plus, Loader2 } from "lucide-react";
import { PhoneInput, DocumentInput, UfInput, CepInput } from "@/components/ui/masked-inputs";

type UserRole = "CLIENT" | "PROVIDER" | "ADMIN" | "FISCAL" | "SELLER";
interface UserData {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  provider: { id: string; tradeName: string | null; legalName: string } | null;
  _count: { orders: number };
}

const ROLE = {
  CLIENT: { label: "Cliente", color: "bg-blue-100 text-blue-800", icon: User },
  PROVIDER: { label: "Fornecedor", color: "bg-purple-100 text-purple-800", icon: Store },
  ADMIN: { label: "Admin", color: "bg-red-100 text-red-800", icon: Shield },
  FISCAL: { label: "Fiscal", color: "bg-green-100 text-green-800", icon: CheckCircle },
  SELLER: { label: "Vendedor", color: "bg-orange-100 text-orange-800", icon: User },
} as const;

export default function UsersPage() {
  const { data: session } = useSession();
  const { toast } = useToast();
  const [users, setUsers] = useState<UserData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterRole, setFilterRole] = useState<UserRole | "all">("all");
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", role: "FISCAL" });

  const load = useCallback(async () => {
    try {
      const data = await api<{ users: UserData[] }>("/api/admin/users");
      setUsers(data.users);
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

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api("/api/admin/users", { method: "POST", body: { ...form, phone: form.phone || undefined } });
      toast({ title: "Usuário criado" });
      setShowCreate(false);
      setForm({ name: "", email: "", phone: "", password: "", role: "FISCAL" });
      await load();
    } catch (err) {
      toast({ title: "Não foi possível criar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (u: UserData) => {
    if (u.isActive && !window.confirm(`Bloquear ${u.name}? A pessoa perde o acesso imediatamente.`)) return;
    setBusyId(u.id);
    try {
      await api(`/api/admin/users/${u.id}`, { method: "PATCH", body: { isActive: !u.isActive } });
      toast({ title: u.isActive ? "Usuário bloqueado" : "Usuário desbloqueado" });
      await load();
    } catch (err) {
      toast({ title: "Não foi possível atualizar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const filtered = users.filter((u) => {
    const q = searchQuery.toLowerCase();
    return (u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)) && (filterRole === "all" || u.role === filterRole);
  });
  const countRole = (r: UserRole) => users.filter((u) => u.role === r).length;

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Gerenciamento de Usuários</h1>
        <p className="mt-1 text-gray-600">Todos os usuários da plataforma. Contas ADMIN e FISCAL só podem ser criadas aqui.</p>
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
        <select
          aria-label="Filtrar por tipo"
          value={filterRole}
          onChange={(e) => setFilterRole(e.target.value as UserRole | "all")}
          className="rounded-md border border-gray-300 px-4 py-2"
        >
          <option value="all">Todos os tipos</option>
          <option value="CLIENT">Clientes</option>
          <option value="PROVIDER">Fornecedores</option>
          <option value="ADMIN">Administradores</option>
          <option value="FISCAL">Fiscais</option>
          <option value="SELLER">Vendedores</option>
        </select>
        <Button onClick={() => setShowCreate(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Novo Usuário
        </Button>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total</CardTitle>
            <Users className="h-4 w-4" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{users.length}</div>
          </CardContent>
        </Card>
        {(["CLIENT", "PROVIDER", "ADMIN"] as const).map((r) => {
          const Icon = ROLE[r].icon;
          return (
            <Card key={r}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{ROLE[r].label}s</CardTitle>
                <Icon className="h-4 w-4" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{countRole(r)}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Lista de Usuários</CardTitle>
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
            <div className="py-12 text-center text-gray-500">Nenhum usuário encontrado</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b text-left text-sm font-medium text-gray-700">
                    <th className="px-4 py-3">Usuário</th>
                    <th className="px-4 py-3">Telefone</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Cadastro</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((u) => {
                    const Icon = ROLE[u.role].icon;
                    const isSelf = u.id === session?.user?.id;
                    return (
                      <tr key={u.id} className="border-b hover:bg-gray-50" data-testid="user-row">
                        <td className="px-4 py-4">
                          <div className="font-medium text-gray-900">{u.name}</div>
                          <div className="text-sm text-gray-500">{u.email}</div>
                          {u.provider && <div className="text-xs text-gray-400">{u.provider.tradeName || u.provider.legalName}</div>}
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-700">{u.phone || "—"}</td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${ROLE[u.role].color}`}>
                            <Icon className="h-3 w-3" />
                            {ROLE[u.role].label}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${u.isActive ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
                            {u.isActive ? "Ativo" : "Bloqueado"}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-700">{new Date(u.createdAt).toLocaleDateString("pt-BR", { timeZone: "UTC" })}</td>
                        <td className="px-4 py-4 text-right">
                          {isSelf ? (
                            <span className="text-xs text-gray-400">Você</span>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busyId === u.id}
                              className={u.isActive ? "text-red-600" : "text-green-600"}
                              onClick={() => toggle(u)}
                            >
                              {u.isActive ? <Ban className="mr-1 h-4 w-4" /> : <CheckCircle className="mr-1 h-4 w-4" />}
                              {u.isActive ? "Bloquear" : "Desbloquear"}
                            </Button>
                          )}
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

      <Modal open={showCreate} onClose={() => !saving && setShowCreate(false)} title="Novo usuário">
        <form onSubmit={create} className="space-y-4">
          <Field label="Nome">
            <Input required minLength={3} value={form.name} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Email">
            <Input required type="email" value={form.email} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Telefone (opcional)">
            <PhoneInput value={form.phone} onValue={(v) => setForm((f) => ({ ...f, phone: v }))} />
          </Field>
          <Field label="Senha inicial" hint="Mínimo de 6 caracteres">
            <Input required type="password" minLength={6} value={form.password} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, password: e.target.value })} />
          </Field>
          <Field label="Tipo de conta">
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full rounded-md border border-gray-300 px-3 py-2">
              <option value="FISCAL">Fiscal</option>
              <option value="ADMIN">Administrador</option>
              <option value="CLIENT">Cliente</option>
            </select>
          </Field>
          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" className="flex-1" disabled={saving} onClick={() => setShowCreate(false)}>
              Cancelar
            </Button>
            <Button type="submit" className="flex-1" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Criar usuário"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
