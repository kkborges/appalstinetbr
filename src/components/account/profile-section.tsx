// src/components/account/profile-section.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { Loader2, Camera, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/modal";
import { DocumentInput, PhoneInput } from "@/components/ui/masked-inputs";
import { useToast } from "@/components/ui/use-toast";
import { UserAvatar } from "@/components/account/avatar";
import { api } from "@/lib/api-client";
import { AVATAR_MAX_BYTES, type AccountProfile } from "@/lib/account";

/** Aba "Meus dados": nome, telefone, CPF (uma vez) e foto. O e-mail é só leitura. */
export function ProfileSection() {
  const { toast } = useToast();
  const { update } = useSession();
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState({ name: "", phone: "", document: "" });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const fill = (p: AccountProfile) => {
    setProfile(p);
    setForm({ name: p.name, phone: p.phone ?? "", document: p.document ?? "" });
  };

  useEffect(() => {
    api<{ profile: AccountProfile }>("/api/account/profile")
      .then((d) => fill(d.profile))
      .catch((e) => setLoadError((e as Error).message));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const d = await api<{ profile: AccountProfile }>("/api/account/profile", {
        method: "PUT",
        body: { name: form.name, phone: form.phone, document: profile?.documentLocked ? undefined : form.document },
      });
      fill(d.profile);
      await update(); // o servidor relê nome e foto do banco (nada do navegador vai para a sessão)
      toast({ title: "Dados atualizados" });
    } catch (err) {
      toast({ title: "Não foi possível salvar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const uploadAvatar = async (file: File) => {
    if (file.size > AVATAR_MAX_BYTES) {
      toast({ title: "Imagem muito grande", description: "Use uma foto de até 2 MB.", variant: "destructive" });
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/account/avatar", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
      setProfile((p) => (p ? { ...p, image: data.image } : p));
      await update();
      toast({ title: "Foto atualizada" });
    } catch (err) {
      toast({ title: "Não foi possível enviar a foto", description: (err as Error).message, variant: "destructive" });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const removeAvatar = async () => {
    setUploading(true);
    try {
      await api("/api/account/avatar", { method: "DELETE" });
      setProfile((p) => (p ? { ...p, image: null } : p));
      await update();
      toast({ title: "Foto removida" });
    } catch (err) {
      toast({ title: "Não foi possível remover a foto", description: (err as Error).message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  if (loadError) return <p className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">{loadError}</p>;
  if (!profile) return <Loader2 className="mx-auto my-12 h-6 w-6 animate-spin text-gray-400" />;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Meus dados</CardTitle>
        <CardDescription>Esses dados aparecem para o fornecedor nos seus pedidos.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex items-center gap-4">
          <UserAvatar name={profile.name} image={profile.image} className="h-20 w-20 text-xl" />
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && uploadAvatar(e.target.files[0])}
            />
            <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
              {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Camera className="mr-2 h-4 w-4" />}
              {profile.image ? "Trocar foto" : "Adicionar foto"}
            </Button>
            {profile.image && (
              <Button type="button" variant="ghost" size="sm" disabled={uploading} onClick={removeAvatar}>
                <Trash2 className="mr-2 h-4 w-4" />
                Remover
              </Button>
            )}
          </div>
        </div>

        <form onSubmit={save} className="space-y-4">
          <Field label="Nome">
            <Input required minLength={2} maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="E-mail" hint="O e-mail é usado para entrar e não pode ser alterado por aqui.">
            <Input value={profile.email} disabled readOnly />
          </Field>
          <Field label="Telefone (opcional)">
            <PhoneInput value={form.phone} onValue={(v) => setForm({ ...form, phone: v })} />
          </Field>
          <Field
            label="CPF (opcional)"
            hint={profile.documentLocked ? "Seu CPF já está salvo. Para alterá-lo, fale com o suporte." : "Depois de salvo, o CPF só pode ser alterado pelo suporte."}
          >
            <DocumentInput
              placeholder="000.000.000-00"
              maxLength={14}
              value={form.document}
              disabled={profile.documentLocked}
              onValue={(v) => setForm({ ...form, document: v })}
            />
          </Field>
          <Button type="submit" disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar dados"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
