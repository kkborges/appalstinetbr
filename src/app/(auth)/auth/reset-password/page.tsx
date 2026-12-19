"use client";

import { Logo } from "@/components/brand/logo";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api-client";

function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password !== confirm) return setError("As senhas não conferem.");
    setLoading(true);
    try {
      await api("/api/auth/reset-password", { method: "POST", body: { token, password } });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  if (!token) return <p className="text-sm text-red-600">Link inválido. <Link className="text-blue-600 underline" href="/auth/forgot-password">Peça um novo</Link>.</p>;
  if (done)
    return (
      <div className="space-y-4">
        <p className="rounded bg-green-50 p-3 text-sm text-green-800">Senha alterada com sucesso.</p>
        <Link href="/auth/login"><Button className="w-full">Entrar</Button></Link>
      </div>
    );
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="pw">Nova senha</Label>
        <Input id="pw" type="password" required minLength={6} autoComplete="new-password" value={password} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)} disabled={loading} placeholder="Mínimo 6 caracteres" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="pw2">Repita a nova senha</Label>
        <Input id="pw2" type="password" required minLength={6} autoComplete="new-password" value={confirm} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setConfirm(e.target.value)} disabled={loading} />
      </div>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      <Button type="submit" className="w-full" disabled={loading}>{loading ? "Salvando..." : "Salvar nova senha"}</Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <Logo className="mx-auto mb-2 h-12 w-auto" />
          <CardTitle>Criar nova senha</CardTitle>
          <CardDescription>Escolha uma senha nova para a sua conta.</CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={null}>
            <ResetForm />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}
