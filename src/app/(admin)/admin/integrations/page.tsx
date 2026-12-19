"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle, Loader2, Mail, CreditCard, ImageIcon, XCircle, KeyRound, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/modal";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";
import { SERVICES, type FieldDef, type ServiceDef } from "@/lib/integrations-meta";

type ServerState = Record<string, { config: Record<string, unknown>; secretsSet: Record<string, boolean>; updatedAt: string | null }>;
const ICONS = { smtp: Mail, payment: CreditCard, storage: ImageIcon, oauth: LogIn } as const;

function ServiceCard({ def, state, onSaved }: { def: ServiceDef; state: ServerState[string]; onSaved: () => void }) {
  const { toast } = useToast();
  const [config, setConfig] = useState<Record<string, any>>(state.config);
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [clear, setClear] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const Icon = ICONS[def.key];

  useEffect(() => setConfig(state.config), [state]);

  const save = async () => {
    setSaving(true);
    try {
      const secretsBody: Record<string, string | null> = {};
      for (const f of def.fields.filter((x) => x.secret)) secretsBody[f.name] = clear[f.name] ? null : secrets[f.name] ?? "";
      await api(`/api/admin/integrations/${def.key}`, { method: "PUT", body: { config, secrets: secretsBody } });
      setSecrets({});
      setClear({});
      toast({ title: `${def.title}: configuração salva` });
      onSaved();
    } catch (e) {
      toast({ title: "Não foi possível salvar", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    setTesting(true);
    setResult(null);
    try {
      setResult(await api<{ ok: boolean; message: string }>(`/api/admin/integrations/${def.key}/test`, { method: "POST" }));
    } catch (e) {
      setResult({ ok: false, message: (e as Error).message });
    } finally {
      setTesting(false);
    }
  };

  const input = (f: FieldDef) => {
    if (f.type === "boolean")
      return (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="rounded" checked={!!config[f.name]} onChange={(e) => setConfig({ ...config, [f.name]: e.target.checked })} />
          {f.label}
        </label>
      );
    if (f.type === "select")
      return (
        <Field label={f.label}>
          <select className="w-full rounded-md border border-gray-300 px-3 py-2" value={config[f.name] ?? f.options?.[0].value} onChange={(e) => setConfig({ ...config, [f.name]: e.target.value })}>
            {f.options!.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </Field>
      );
    if (f.secret) {
      const isSet = state.secretsSet[f.name];
      return (
        <Field label={f.label} hint={isSet && !clear[f.name] ? "Já definido. Deixe em branco para manter, ou digite para trocar." : f.hint}>
          <div className="flex gap-2">
            <Input
              type="password"
              autoComplete="new-password"
              value={secrets[f.name] ?? ""}
              disabled={clear[f.name]}
              placeholder={isSet ? "•••••••• (definido)" : f.placeholder}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSecrets({ ...secrets, [f.name]: e.target.value })}
            />
            {isSet && (
              <Button type="button" variant="outline" size="sm" onClick={() => setClear({ ...clear, [f.name]: !clear[f.name] })}>
                {clear[f.name] ? "Desfazer" : "Remover"}
              </Button>
            )}
          </div>
        </Field>
      );
    }
    return (
      <Field label={f.label} hint={f.hint}>
        <Input
          type={f.type === "number" ? "number" : "text"}
          placeholder={f.placeholder}
          value={config[f.name] ?? ""}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setConfig({ ...config, [f.name]: e.target.value })}
        />
      </Field>
    );
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Icon className="h-5 w-5 text-blue-600" />
          <CardTitle>{def.title}</CardTitle>
        </div>
        <CardDescription>{def.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          {def.fields.map((f) => (
            <div key={f.name} className={f.type === "boolean" ? "md:col-span-2" : ""}>{input(f)}</div>
          ))}
        </div>
        {def.key === "oauth" && (
          <div className="rounded-md border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
            <p className="mb-2 font-semibold">Endereços de retorno (cole nos painéis do Google e do Facebook)</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Google (Console de APIs › Credenciais › ID do cliente OAuth, tipo “Aplicativo da Web”):{" "}
                <code className="select-all break-all rounded bg-white px-1 py-0.5">{typeof window !== "undefined" ? window.location.origin : ""}/api/auth/callback/google</code></li>
              <li>Facebook (Meta for Developers › Login do Facebook › URIs de redirecionamento OAuth válidos):{" "}
                <code className="select-all break-all rounded bg-white px-1 py-0.5">{typeof window !== "undefined" ? window.location.origin : ""}/api/auth/callback/facebook</code></li>
            </ul>
            <p className="mt-2">O botão de cada rede só aparece na tela de login depois que o ID e o segredo dela estiverem salvos.</p>
          </div>
        )}
        {def.key === "payment" && (
          <div className="rounded-md border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
            <p className="mb-2 font-semibold">Como ativar o pagamento online (Stripe)</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>No painel do Stripe, copie a <strong>chave secreta</strong> (Desenvolvedores › Chaves de API) e cole acima. Comece com uma chave de <strong>teste</strong> (sk_test_…).</li>
              <li>
                Em Desenvolvedores › Webhooks, crie um endpoint com este endereço:{" "}
                <code className="select-all break-all rounded bg-white px-1 py-0.5">{typeof window !== "undefined" ? window.location.origin : ""}/api/webhooks/stripe</code>
              </li>
              <li>Eventos: <code>checkout.session.completed</code>, <code>checkout.session.async_payment_succeeded</code>, <code>checkout.session.async_payment_failed</code> e <code>checkout.session.expired</code>.</li>
              <li>Copie o <strong>segredo de assinatura</strong> (whsec_…) do endpoint e cole acima. Salve e clique em “Testar”.</li>
              <li>Ative o <strong>Stripe Connect</strong> na sua conta (Conectar › Começar). Cada fornecedor conecta a própria conta em Configurações › Receber pagamentos online, e só depois pode ativar “Pagamento online”.</li>
              <li>Pagamento vai <strong>direto para a conta do fornecedor</strong>; a plataforma retém a comissão definida acima. Estornos devolvem o valor ao cliente e a comissão.</li>
            </ol>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2 h-4 w-4" />}
            Salvar
          </Button>
          <Button variant="outline" onClick={test} disabled={testing || saving}>
            {testing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Testar configuração salva
          </Button>
          {state.updatedAt && <span className="text-xs text-gray-500">Salvo em {new Date(state.updatedAt).toLocaleString("pt-BR")}</span>}
        </div>
        {result && (
          <p role="status" className={`flex items-start gap-2 rounded p-3 text-sm ${result.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
            {result.ok ? <CheckCircle className="mt-0.5 h-4 w-4 shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" />}
            {result.message}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export default function IntegrationsPage() {
  const [state, setState] = useState<ServerState | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setState((await api<{ integrations: ServerState }>("/api/admin/integrations")).integrations);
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
        <h1 className="text-3xl font-bold text-gray-900">Integrações</h1>
        <p className="mt-1 text-gray-600">Cadastre aqui os serviços externos. Senhas e chaves são guardadas criptografadas e nunca voltam para a tela.</p>
      </div>
      {error && <p className="mb-4 text-red-600">{error}</p>}
      {!state ? (
        <div className="flex justify-center p-16 text-gray-500"><Loader2 className="h-6 w-6 animate-spin" /></div>
      ) : (
        <div className="space-y-6">
          {SERVICES.map((d) => (
            <ServiceCard key={d.key} def={d} state={state[d.key]} onSaved={load} />
          ))}
        </div>
      )}
    </div>
  );
}
