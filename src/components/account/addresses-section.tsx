// src/components/account/addresses-section.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal, Field } from "@/components/ui/modal";
import { useToast } from "@/components/ui/use-toast";
import { AddressFields, emptyAddressValue, type AddressValue } from "@/components/account/address-fields";
import { api } from "@/lib/api-client";
import { formatAddress, MAX_ADDRESSES, type SavedAddress } from "@/lib/address";

type Editing = { id: string | null; label: string; isDefault: boolean };

/** Aba "Endereços": vários endereços, um padrão (usado para preencher o carrinho). */
export function AddressesSection() {
  const { toast } = useToast();
  const [list, setList] = useState<SavedAddress[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [fields, setFields] = useState<AddressValue>(emptyAddressValue);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setList((await api<{ addresses: SavedAddress[] }>("/api/account/addresses")).addresses);
      setLoadError("");
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const openNew = () => {
    setFields(emptyAddressValue);
    setEditing({ id: null, label: "", isDefault: (list?.length ?? 0) === 0 });
  };
  const openEdit = (a: SavedAddress) => {
    setFields({ street: a.street, number: a.number, complement: a.complement ?? "", neighborhood: a.neighborhood, city: a.city, state: a.state, zipCode: a.zipCode });
    setEditing({ id: a.id, label: a.label ?? "", isDefault: a.isDefault });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const body = { ...fields, label: editing.label, isDefault: editing.isDefault };
      if (editing.id) await api(`/api/account/addresses/${editing.id}`, { method: "PUT", body });
      else await api("/api/account/addresses", { method: "POST", body });
      setEditing(null);
      await load();
      toast({ title: "Endereço salvo" });
    } catch (err) {
      toast({ title: "Não foi possível salvar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const makeDefault = async (a: SavedAddress) => {
    setBusyId(a.id);
    try {
      await api(`/api/account/addresses/${a.id}`, {
        method: "PUT",
        body: { label: a.label ?? "", street: a.street, number: a.number, complement: a.complement ?? "", neighborhood: a.neighborhood, city: a.city, state: a.state, zipCode: a.zipCode, isDefault: true },
      });
      await load();
    } catch (err) {
      toast({ title: "Não foi possível alterar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (a: SavedAddress) => {
    if (!window.confirm(`Apagar o endereço "${a.label || formatAddress(a)}"? Seus pedidos antigos não mudam.`)) return;
    setBusyId(a.id);
    try {
      await api(`/api/account/addresses/${a.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      toast({ title: "Não foi possível apagar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  if (loadError) return <p className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">{loadError}</p>;
  if (!list) return <Loader2 className="mx-auto my-12 h-6 w-6 animate-spin text-gray-400" />;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle>Endereços</CardTitle>
          <CardDescription>O endereço padrão já vem preenchido no carrinho.</CardDescription>
        </div>
        <Button size="sm" onClick={openNew} disabled={list.length >= MAX_ADDRESSES}>
          <Plus className="mr-2 h-4 w-4" />
          Novo endereço
        </Button>
      </CardHeader>
      <CardContent>
        {list.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">Você ainda não salvou nenhum endereço.</p>
        ) : (
          <ul className="divide-y">
            {list.map((a) => (
              <li key={a.id} className="flex items-start gap-3 py-3">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-gray-400" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-gray-900">
                    {a.label || "Endereço"}
                    {a.isDefault && <span className="ml-2 rounded bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-700">Padrão</span>}
                  </p>
                  <p className="text-sm text-gray-600">{formatAddress(a)}</p>
                  <p className="text-xs text-gray-500">CEP {a.zipCode}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  {!a.isDefault && (
                    <Button variant="ghost" size="sm" title="Tornar padrão" disabled={busyId === a.id} onClick={() => makeDefault(a)}>
                      <Star className="h-4 w-4" />
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" title="Editar" disabled={busyId === a.id} onClick={() => openEdit(a)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" title="Apagar" disabled={busyId === a.id} onClick={() => remove(a)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {list.length >= MAX_ADDRESSES && <p className="mt-3 text-xs text-gray-500">Limite de {MAX_ADDRESSES} endereços. Apague um para incluir outro.</p>}
      </CardContent>

      <Modal open={!!editing} title={editing?.id ? "Editar endereço" : "Novo endereço"} onClose={() => setEditing(null)}>
        {editing && (
          <form onSubmit={save} className="space-y-3">
            <Field label="Apelido (opcional)" hint='Ex.: "Casa", "Trabalho"'>
              <Input maxLength={30} value={editing.label} onChange={(e) => setEditing({ ...editing, label: e.target.value })} />
            </Field>
            <AddressFields value={fields} onChange={setFields} />
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={editing.isDefault} onChange={(e) => setEditing({ ...editing, isDefault: e.target.checked })} />
              Usar como endereço padrão
            </label>
            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" className="flex-1" disabled={saving} onClick={() => setEditing(null)}>
                Cancelar
              </Button>
              <Button type="submit" className="flex-1" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar endereço"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </Card>
  );
}
