"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Field } from "@/components/ui/modal";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";
import { Save, Store, MapPin, Clock, CreditCard, Bell, Lock, Loader2 } from "lucide-react";
import { PhoneInput, DocumentInput, UfInput, CepInput } from "@/components/ui/masked-inputs";
import { NotificationPrefsForm } from "@/components/notifications";

type PaymentKey = "CASH_ON_DELIVERY" | "PIX" | "DEBIT_CARD" | "CREDIT_CARD" | "ONLINE";
const PAYMENT_METHOD_NAME: Record<PaymentKey, string> = {
  CASH_ON_DELIVERY: "Dinheiro",
  PIX: "PIX",
  DEBIT_CARD: "Cartão de débito",
  CREDIT_CARD: "Cartão de crédito",
  ONLINE: "Pagamento online no app (cartão/PIX pelo Stripe)",
};
type Hours = Record<string, { open: string; close: string; closed: boolean }>;
const DAYS: [string, string][] = [
  ["monday", "Segunda-feira"],
  ["tuesday", "Terça-feira"],
  ["wednesday", "Quarta-feira"],
  ["thursday", "Quinta-feira"],
  ["friday", "Sexta-feira"],
  ["saturday", "Sábado"],
  ["sunday", "Domingo"],
];
const defaultHours = (): Hours =>
  Object.fromEntries(DAYS.map(([k]) => [k, { open: "09:00", close: "18:00", closed: k === "sunday" }]));

interface ProviderData {
  legalName: string;
  document: string;
  tradeName: string | null;
  description: string | null;
  phone: string;
  whatsapp: string | null;
  website: string | null;
  instagram: string | null;
  facebook: string | null;
  street: string;
  number: string;
  complement: string | null;
  neighborhood: string;
  city: string;
  state: string;
  zipCode: string;
  businessHours: Hours | null;
  acceptedPayments?: PaymentKey[];
  onlinePaymentsAvailable?: boolean;
  stripeOnboarded?: boolean;
  pixKey?: string | null;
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
  const [data, setData] = useState<ProviderData | null>(null);
  const [hours, setHours] = useState<Hours>(defaultHours());
  const [isOwner, setIsOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<PaymentKey[]>([]);
  const [pixKey, setPixKey] = useState("");
  const [pwd, setPwd] = useState({ currentPassword: "", newPassword: "", confirm: "" });

  const load = useCallback(async () => {
    try {
      const res = await api<{ provider: ProviderData; memberRole: string }>("/api/provider/me");
      setData(res.provider);
      setHours({ ...defaultHours(), ...(res.provider.businessHours ?? {}) });
      setIsOwner(res.memberRole === "OWNER");
      setAccepted(res.provider.acceptedPayments ?? []);
      setPixKey(res.provider.pixKey ?? "");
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

  // Situação da conta Stripe (Connect)
  const [stripe, setStripe] = useState<{ available: boolean; status: "none" | "pending" | "active"; feePercent: number; mode: string | null; warning?: string } | null>(null);
  const [stripeBusy, setStripeBusy] = useState(false);
  const loadStripe = useCallback(async () => {
    try {
      setStripe(await api("/api/provider/stripe"));
    } catch {
      setStripe(null);
    }
  }, []);
  useEffect(() => {
    loadStripe().then(() => load());
  }, [loadStripe, load]);
  const stripeGo = async (action: "connect" | "dashboard") => {
    setStripeBusy(true);
    try {
      const { url } = await api<{ url: string }>("/api/provider/stripe", { method: "POST", body: { action } });
      if (action === "dashboard") window.open(url, "_blank", "noopener");
      else window.location.href = url;
    } catch (err) {
      toast({ title: "Não foi possível abrir o Stripe", description: (err as Error).message, variant: "destructive" });
    } finally {
      setStripeBusy(false);
    }
  };

  const set = (key: keyof ProviderData, value: string) => setData((d) => (d ? { ...d, [key]: value } : d));
  const blank = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

  const save = async (section: string, body: Record<string, unknown>, ok: string) => {
    setSaving(section);
    try {
      await api("/api/provider/me", { method: "PATCH", body });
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

  if (loading) {
    return (
      <div className="flex justify-center p-16 text-gray-500">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }
  if (loadError || !data) {
    return (
      <div className="p-8">
        <p className="mb-4 text-red-600">{loadError || "Não foi possível carregar as configurações"}</p>
        <Button variant="outline" onClick={load}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  const SaveBtn = ({ section, label, onClick }: { section: string; label: string; onClick: () => void }) =>
    isOwner ? (
      <div className="flex justify-end">
        <Button type="button" disabled={saving !== null} onClick={onClick}>
          {saving === section ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          {label}
        </Button>
      </div>
    ) : null;

  const text = (key: keyof ProviderData, label: string, extra: Record<string, unknown> = {}) => (
    <Field label={label}>
      <Input
        disabled={!isOwner}
        value={(data[key] as string | null) ?? ""}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => set(key, e.target.value)}
        {...extra}
      />
    </Field>
  );

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Configurações</h1>
        <p className="mt-1 text-gray-600">Gerencie as informações do seu estabelecimento</p>
      </div>

      {!isOwner && (
        <div className="mb-6 rounded-md border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800">
          Somente o proprietário pode alterar os dados do negócio. Você pode trocar a sua própria senha abaixo.
        </div>
      )}

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Store className="h-5 w-5 text-blue-600" />
              <CardTitle>Informações do Negócio</CardTitle>
            </div>
            <CardDescription>Razão social e documento são definidos no cadastro e não podem ser alterados aqui</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Razão social">
                <Input disabled value={data.legalName} readOnly />
              </Field>
              <Field label="CNPJ / CPF">
                <Input disabled value={data.document} readOnly />
              </Field>
              {text("tradeName", "Nome fantasia")}
              <Field label="Telefone">
                <PhoneInput disabled={!isOwner} value={data.phone ?? ""} onValue={(v) => set("phone", v)} />
              </Field>
            </div>
            <Field label="Descrição do negócio">
              <textarea
                disabled={!isOwner}
                className="min-h-[100px] w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
                value={data.description ?? ""}
                onChange={(e) => set("description", e.target.value)}
              />
            </Field>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="WhatsApp">
                <PhoneInput disabled={!isOwner} value={data.whatsapp ?? ""} onValue={(v) => set("whatsapp", v)} />
              </Field>
              {text("website", "Website")}
              {text("instagram", "Instagram")}
              {text("facebook", "Facebook")}
            </div>
            <SaveBtn
              section="business"
              label="Salvar informações"
              onClick={() =>
                save(
                  "business",
                  {
                    tradeName: blank(data.tradeName),
                    description: blank(data.description),
                    phone: data.phone,
                    whatsapp: blank(data.whatsapp),
                    website: blank(data.website),
                    instagram: blank(data.instagram),
                    facebook: blank(data.facebook),
                  },
                  "Informações salvas"
                )
              }
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-blue-600" />
              <CardTitle>Endereço</CardTitle>
            </div>
            <CardDescription>Localização do estabelecimento</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="md:col-span-2">{text("street", "Rua/Avenida")}</div>
              {text("number", "Número")}
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {text("complement", "Complemento")}
              {text("neighborhood", "Bairro")}
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {text("city", "Cidade")}
              <Field label="Estado (UF)">
                <UfInput disabled={!isOwner} value={data.state ?? ""} onValue={(v) => set("state", v)} />
              </Field>
              <Field label="CEP">
                <CepInput
                  disabled={!isOwner}
                  value={data.zipCode ?? ""}
                  onValue={(v) => set("zipCode", v)}
                  onAddress={(a) => {
                    if (a.street) set("street", a.street);
                    if (a.neighborhood) set("neighborhood", a.neighborhood);
                    if (a.city) set("city", a.city);
                    if (a.state) set("state", a.state);
                  }}
                />
              </Field>
            </div>
            <SaveBtn
              section="address"
              label="Salvar endereço"
              onClick={() =>
                save(
                  "address",
                  {
                    street: data.street,
                    number: data.number,
                    complement: blank(data.complement),
                    neighborhood: data.neighborhood,
                    city: data.city,
                    state: data.state.toUpperCase(),
                    zipCode: data.zipCode,
                  },
                  "Endereço salvo"
                )
              }
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-blue-600" />
              <CardTitle>Horário de Funcionamento</CardTitle>
            </div>
            <CardDescription>Defina os horários de abertura e fechamento</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {DAYS.map(([key, label]) => (
                <div key={key} className="flex flex-wrap items-center gap-4 border-b py-2 last:border-0">
                  <div className="w-32 text-sm font-medium text-gray-700">{label}</div>
                  <Input
                    type="time"
                    aria-label={`${label} abre`}
                    className="w-32"
                    disabled={!isOwner || hours[key].closed}
                    value={hours[key].open}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setHours({ ...hours, [key]: { ...hours[key], open: e.target.value } })}
                  />
                  <span className="text-gray-500">até</span>
                  <Input
                    type="time"
                    aria-label={`${label} fecha`}
                    className="w-32"
                    disabled={!isOwner || hours[key].closed}
                    value={hours[key].close}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setHours({ ...hours, [key]: { ...hours[key], close: e.target.value } })}
                  />
                  <label className="ml-auto flex items-center gap-2 text-sm text-gray-600">
                    <input
                      type="checkbox"
                      className="rounded"
                      disabled={!isOwner}
                      checked={hours[key].closed}
                      onChange={(e) => setHours({ ...hours, [key]: { ...hours[key], closed: e.target.checked } })}
                    />
                    Fechado
                  </label>
                </div>
              ))}
            </div>
            <div className="mt-4">
              <SaveBtn section="hours" label="Salvar horários" onClick={() => save("hours", { businessHours: hours }, "Horários salvos")} />
            </div>
          </CardContent>
        </Card>

        {stripe?.available && (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-blue-600" />
                <CardTitle>Receber pagamentos online</CardTitle>
                {stripe.status === "active" && <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">Conta ativa</span>}
                {stripe.status === "pending" && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Cadastro incompleto</span>}
              </div>
              <CardDescription>
                O cliente paga no app e o valor vai direto para a sua conta no Stripe (cartão e PIX, conforme a sua conta). A plataforma retém{" "}
                <strong>{stripe.feePercent}%</strong> de cada pagamento online.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {stripe.warning && <p className="text-sm text-amber-700">{stripe.warning}</p>}
              {stripe.status === "none" && <p className="text-sm text-gray-600">Você será levado ao Stripe para informar os dados do negócio e da conta bancária. Leva alguns minutos.</p>}
              {stripe.status === "pending" && <p className="text-sm text-gray-600">Falta concluir o cadastro no Stripe para começar a receber.</p>}
              {stripe.status === "active" && <p className="text-sm text-gray-600">Tudo certo. Ative “Pagamento online” em Formas de pagamento, logo abaixo.</p>}
              {isOwner ? (
                <div className="flex flex-wrap gap-2">
                  {stripe.status !== "active" && (
                    <Button disabled={stripeBusy} onClick={() => stripeGo("connect")}>
                      {stripeBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {stripe.status === "none" ? "Conectar conta Stripe" : "Continuar cadastro no Stripe"}
                    </Button>
                  )}
                  {stripe.status === "active" && (
                    <Button variant="outline" disabled={stripeBusy} onClick={() => stripeGo("dashboard")}>
                      Abrir meu painel do Stripe
                    </Button>
                  )}
                  <Button variant="ghost" onClick={() => loadStripe().then(load)}>Atualizar situação</Button>
                </div>
              ) : (
                <p className="text-sm text-gray-500">Somente o proprietário pode conectar a conta.</p>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-blue-600" />
              <CardTitle>Formas de pagamento</CardTitle>
            </div>
            <CardDescription>Métodos que o seu negócio aceita. O pagamento é combinado diretamente com o cliente, na entrega ou retirada.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.entries(PAYMENT_METHOD_NAME) as [PaymentKey, string][]).filter(([k]) => k !== "ONLINE" || (data.onlinePaymentsAvailable && data.stripeOnboarded) || accepted.includes("ONLINE")).map(([k, label]) => (
                <label key={k} className="flex items-center gap-2 rounded-md border p-3 text-sm">
                  <input
                    type="checkbox"
                    className="rounded"
                    disabled={!isOwner}
                    checked={accepted.includes(k)}
                    onChange={() => setAccepted((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]))}
                  />
                  {label}
                </label>
              ))}
            </div>
            {accepted.includes("PIX") && (
              <Field label="Chave PIX (exibida ao cliente depois do pedido)">
                <Input
                  disabled={!isOwner}
                  value={pixKey}
                  maxLength={140}
                  placeholder="CPF/CNPJ, e-mail, telefone ou chave aleatória"
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPixKey(e.target.value)}
                />
              </Field>
            )}
            {accepted.length === 0 && <p className="text-sm text-red-600">Aceite ao menos uma forma de pagamento.</p>}
            <SaveBtn
              section="payments"
              label="Salvar pagamentos"
              onClick={() => save("payments", { acceptedPayments: accepted, pixKey: accepted.includes("PIX") ? pixKey : null }, "Formas de pagamento salvas")}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-blue-600" />
              <CardTitle>Notificações</CardTitle>
            </div>
            <CardDescription>Os avisos aparecem no sino do painel. Escolha quais você quer receber (vale para o seu usuário).</CardDescription>
          </CardHeader>
          <CardContent>
            <NotificationPrefsForm />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-blue-600" />
              <CardTitle>Segurança</CardTitle>
            </div>
            <CardDescription>Altere a senha da sua conta</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={changePassword} className="space-y-4">
              <Field label="Senha atual">
                <Input required type="password" autoComplete="current-password" value={pwd.currentPassword} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPwd({ ...pwd, currentPassword: e.target.value })} />
              </Field>
              <Field label="Nova senha" hint="Mínimo de 6 caracteres">
                <Input required type="password" minLength={6} autoComplete="new-password" value={pwd.newPassword} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPwd({ ...pwd, newPassword: e.target.value })} />
              </Field>
              <Field label="Confirmar nova senha">
                <Input required type="password" minLength={6} autoComplete="new-password" value={pwd.confirm} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPwd({ ...pwd, confirm: e.target.value })} />
              </Field>
              <div className="flex justify-end">
                <Button type="submit" disabled={saving !== null}>
                  {saving === "password" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                  Alterar senha
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
