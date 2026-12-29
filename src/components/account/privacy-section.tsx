// src/components/account/privacy-section.tsx
"use client";

import { useEffect, useState } from "react";
import { Download, Loader2, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/use-toast";
import { appSignOut } from "@/components/pwa/pwa-provider";
import { api } from "@/lib/api-client";
import { DELETE_CONFIRM_WORD } from "@/lib/account";

/** Aba "Privacidade": baixar meus dados (JSON) e excluir a conta. */
export function PrivacySection() {
  const { toast } = useToast();
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    api<{ security: { hasPassword: boolean } }>("/api/account/security")
      .then((d) => setHasPassword(d.security.hasPassword))
      .catch(() => setHasPassword(true));
  }, []);

  const remove = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleting(true);
    try {
      await api("/api/account", { method: "DELETE", body: { confirm, password: password || undefined } });
      toast({ title: "Conta excluída", description: "Seus dados pessoais foram apagados." });
      await appSignOut("/");
    } catch (err) {
      toast({ title: "Não foi possível excluir", description: (err as Error).message, variant: "destructive" });
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Baixar meus dados</CardTitle>
          <CardDescription>Um arquivo com seus dados, endereços, pedidos, avaliações e avisos.</CardDescription>
        </CardHeader>
        <CardContent>
          <a href="/api/account/export" download>
            <Button variant="outline">
              <Download className="mr-2 h-4 w-4" />
              Baixar arquivo
            </Button>
          </a>
        </CardContent>
      </Card>

      <Card className="border-red-200">
        <CardHeader>
          <CardTitle className="text-red-700">Excluir conta</CardTitle>
          <CardDescription>
            Apagamos seus dados pessoais: nome, e-mail, telefone, CPF, foto, senha, endereços e avisos. Seus pedidos continuam para o fornecedor e
            para a parte fiscal, mas sem o seu nome e sem o endereço. Não dá para desfazer.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="destructive" onClick={() => setOpen(true)}>
            <Trash2 className="mr-2 h-4 w-4" />
            Excluir minha conta
          </Button>
          <p className="mt-2 text-xs text-gray-500">Se houver pedido em andamento, a exclusão só fica disponível depois que ele terminar.</p>
        </CardContent>
      </Card>

      <Modal open={open} title="Excluir minha conta" onClose={() => !deleting && setOpen(false)}>
        <form onSubmit={remove} className="space-y-3">
          <p className="text-sm text-gray-700">Esta ação não pode ser desfeita.</p>
          <Field label={`Digite ${DELETE_CONFIRM_WORD} para confirmar`}>
            <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
          </Field>
          {hasPassword !== false && (
            <Field label="Sua senha">
              <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          )}
          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" className="flex-1" disabled={deleting} onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" className="flex-1" disabled={deleting || confirm.trim().toUpperCase() !== DELETE_CONFIRM_WORD}>
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Excluir conta"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
