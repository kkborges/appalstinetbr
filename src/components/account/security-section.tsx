// src/components/account/security-section.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/modal";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";

interface SecurityInfo {
  email: string;
  hasPassword: boolean;
  linkedProviders: string[];
  availableProviders: string[]; // logins sociais ligados no app (Admin > Integrações)
}

const PROVIDER_LABEL: Record<string, string> = { google: "Google", facebook: "Facebook" };

/** Aba "Segurança": trocar a senha (reaproveita /api/account/password) e ver os logins sociais ligados. */
export function SecuritySection() {
  const { toast } = useToast();
  const [info, setInfo] = useState<SecurityInfo | null>(null);
  const [loadError, setLoadError] = useState("");
  const [pwd, setPwd] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<{ security: SecurityInfo }>("/api/account/security")
      .then((d) => setInfo(d.security))
      .catch((e) => setLoadError((e as Error).message));
  }, []);

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwd.newPassword !== pwd.confirm) {
      toast({ title: "As senhas não conferem", description: "Digite a mesma nova senha nos dois campos.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      await api("/api/account/password", { method: "POST", body: { currentPassword: pwd.currentPassword, newPassword: pwd.newPassword } });
      toast({ title: "Senha alterada com sucesso" });
      setPwd({ currentPassword: "", newPassword: "", confirm: "" });
    } catch (err) {
      toast({ title: "Não foi possível alterar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  if (loadError) return <p className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">{loadError}</p>;
  if (!info) return <Loader2 className="mx-auto my-12 h-6 w-6 animate-spin text-gray-400" />;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Senha</CardTitle>
          <CardDescription>Você entra com o e-mail {info.email}.</CardDescription>
        </CardHeader>
        <CardContent>
          {info.hasPassword ? (
            <form onSubmit={changePassword} className="max-w-md space-y-3">
              <Field label="Senha atual">
                <Input type="password" autoComplete="current-password" required value={pwd.currentPassword} onChange={(e) => setPwd({ ...pwd, currentPassword: e.target.value })} />
              </Field>
              <Field label="Nova senha" hint="Mínimo de 6 caracteres">
                <Input type="password" autoComplete="new-password" required minLength={6} value={pwd.newPassword} onChange={(e) => setPwd({ ...pwd, newPassword: e.target.value })} />
              </Field>
              <Field label="Repita a nova senha">
                <Input type="password" autoComplete="new-password" required minLength={6} value={pwd.confirm} onChange={(e) => setPwd({ ...pwd, confirm: e.target.value })} />
              </Field>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Trocar senha"}
              </Button>
              <p className="text-xs text-gray-500">
                Esqueceu a senha atual?{" "}
                <Link href="/auth/forgot-password" className="text-blue-600 hover:underline">
                  Receba um link por e-mail
                </Link>
                .
              </p>
            </form>
          ) : (
            <div className="space-y-3 text-sm text-gray-700">
              <p>Sua conta entra pelo {info.linkedProviders.map((p) => PROVIDER_LABEL[p] ?? p).join(" ou ") || "login social"} e ainda não tem senha.</p>
              <p>Para criar uma senha, peça o link por e-mail. Ele chega em {info.email} e vale por 1 hora.</p>
              <Link href="/auth/forgot-password">
                <Button variant="outline">
                  <KeyRound className="mr-2 h-4 w-4" />
                  Criar senha por e-mail
                </Button>
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

      {(info.linkedProviders.length > 0 || info.availableProviders.length > 0) && (
      <Card>
        <CardHeader>
          <CardTitle>Contas ligadas</CardTitle>
          <CardDescription>Você também pode entrar com estas contas.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2 text-sm">
            {[...new Set([...info.availableProviders, ...info.linkedProviders])].map((p) => {
              const on = info.linkedProviders.includes(p);
              return (
                <li key={p} className="flex items-center gap-2">
                  <CheckCircle2 className={on ? "h-4 w-4 text-green-600" : "h-4 w-4 text-gray-300"} />
                  <span className="font-medium text-gray-900">{PROVIDER_LABEL[p] ?? p}</span>
                  <span className="text-gray-500">{on ? "ligada" : "não ligada"}</span>
                </li>
              );
            })}
          </ul>
          {info.availableProviders.some((p) => !info.linkedProviders.includes(p)) && (
            <p className="mt-3 text-xs text-gray-500">Para ligar uma conta, saia e entre pelo botão dela usando o mesmo e-mail.</p>
          )}
        </CardContent>
      </Card>
      )}
    </div>
  );
}
