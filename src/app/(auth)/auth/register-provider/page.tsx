"use client";

import { Logo } from "@/components/brand/logo";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/modal";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";
import { Store, MapPin, Loader2, CheckCircle } from "lucide-react";
import { PhoneInput, DocumentInput, UfInput, CepInput } from "@/components/ui/masked-inputs";

interface Category {
  id: string;
  name: string;
  icon: string | null;
}

const empty = {
  name: "", email: "", password: "",
  legalName: "", tradeName: "", document: "", description: "", phone: "", whatsapp: "",
  street: "", number: "", complement: "", neighborhood: "", city: "", state: "", zipCode: "",
  latitude: "", longitude: "",
};

export default function RegisterProviderPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = useState(empty);
  // código do vendedor parceiro: vem do link/QR (?ref=) ou do cookie guardado por 30 dias
  const [ref, setRef] = useState("");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("ref");
    const c = document.cookie.split("; ").find((x) => x.startsWith("ref="))?.split("=")[1];
    setRef((q || c || "").toUpperCase().slice(0, 20));
  }, []);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<{ categories: Category[] }>("/api/categories")
      .then((d) => setCategories(d.categories))
      .catch(() => {});
  }, []);

  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < 5 ? [...s, id] : s));

  const locate = () => {
    setGeoError("");
    if (!navigator.geolocation) return setGeoError("Seu navegador não oferece geolocalização. Informe as coordenadas manualmente.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({ ...f, latitude: pos.coords.latitude.toFixed(6), longitude: pos.coords.longitude.toFixed(6) }));
        setLocating(false);
      },
      (err) => {
        setGeoError(err.code === err.PERMISSION_DENIED ? "Permissão negada. Libere a localização ou informe as coordenadas manualmente." : "Não foi possível obter a localização.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selected.length === 0) {
      toast({ title: "Escolha ao menos uma categoria", variant: "destructive" });
      return;
    }
    const latitude = Number(form.latitude.replace(",", "."));
    const longitude = Number(form.longitude.replace(",", "."));
    if (!form.latitude || !form.longitude || Number.isNaN(latitude) || Number.isNaN(longitude)) {
      toast({ title: "Informe a localização do negócio", description: "Use o botão “Usar minha localização atual” no endereço do seu negócio.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      await api("/api/auth/register-provider", {
        method: "POST",
        body: {
          name: form.name, email: form.email, password: form.password,
          legalName: form.legalName, tradeName: form.tradeName || undefined, document: form.document,
          description: form.description || undefined, phone: form.phone, whatsapp: form.whatsapp || undefined,
          street: form.street, number: form.number, complement: form.complement || undefined,
          neighborhood: form.neighborhood, city: form.city, state: form.state.toUpperCase(), zipCode: form.zipCode,
          latitude, longitude, categoryIds: selected, ref: ref || undefined,
        },
      });
      toast({ title: "Negócio cadastrado!", description: "Entre com seu email e senha. Um fiscal vai verificar o endereço." });
      router.push("/auth/login?redirect=/provider/dashboard");
    } catch (err) {
      toast({ title: "Não foi possível cadastrar", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 text-center">
          <Store className="mx-auto mb-2 h-10 w-10 text-purple-600" />
          <h1 className="text-3xl font-bold text-gray-900">Cadastre seu negócio</h1>
          {ref && <p className="mt-2 inline-block rounded-full bg-orange-100 px-3 py-1 text-xs font-medium text-orange-800">Cadastro indicado por um vendedor parceiro ({ref})</p>}
          <p className="mt-1 text-gray-600">Apareça para clientes perto de você. Depois do cadastro, um agente fiscal confirma o endereço e seu negócio recebe o selo <strong>Verificado</strong>.</p>
        </div>

        <form onSubmit={submit} className="space-y-6">
          <Card>
            <CardHeader>
              <Logo className="mx-auto mb-2 h-12 w-auto" />
              <CardTitle>1. Seu acesso</CardTitle>
              <CardDescription>Dados do responsável pela conta</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <Field label="Nome do responsável">
                <Input required minLength={3} value={form.name} onChange={set("name")} autoComplete="name" />
              </Field>
              <Field label="Email">
                <Input required type="email" value={form.email} onChange={set("email")} autoComplete="email" />
              </Field>
              <Field label="Senha" hint="Mínimo de 6 caracteres">
                <Input required type="password" minLength={6} value={form.password} onChange={set("password")} autoComplete="new-password" />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>2. Seu negócio</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <Field label="Razão social ou nome completo">
                <Input required minLength={3} value={form.legalName} onChange={set("legalName")} />
              </Field>
              <Field label="Nome fantasia (opcional)">
                <Input value={form.tradeName} onChange={set("tradeName")} />
              </Field>
              <Field label="CPF ou CNPJ">
                <DocumentInput required value={form.document} onValue={(v) => setForm((f) => ({ ...f, document: v }))} />
              </Field>
              <Field label="Telefone do negócio">
                <PhoneInput required value={form.phone} onValue={(v) => setForm((f) => ({ ...f, phone: v }))} />
              </Field>
              <Field label="WhatsApp (opcional)">
                <PhoneInput value={form.whatsapp} onValue={(v) => setForm((f) => ({ ...f, whatsapp: v }))} />
              </Field>
              <div className="md:col-span-2">
                <Field label="Descrição (opcional)">
                  <textarea
                    maxLength={1000}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="min-h-[80px] w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </Field>
              </div>
              <div className="md:col-span-2">
                <p className="mb-2 text-sm font-medium text-gray-700">Categorias (até 5)</p>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Categorias">
                  {categories.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={selected.includes(c.id)}
                      onClick={() => toggle(c.id)}
                      className={`rounded-full border px-3 py-1.5 text-sm ${selected.includes(c.id) ? "border-purple-600 bg-purple-600 text-white" : "bg-white text-gray-700 hover:bg-gray-50"}`}
                    >
                      {c.icon} {c.name}
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>3. Endereço e localização</CardTitle>
              <CardDescription>É assim que os clientes próximos encontram você. O fiscal confere se a localização bate com o endereço.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-6">
              <div className="md:col-span-4">
                <Field label="Rua/Avenida">
                  <Input required minLength={2} value={form.street} onChange={set("street")} />
                </Field>
              </div>
              <div className="md:col-span-1">
                <Field label="Número">
                  <Input required value={form.number} onChange={set("number")} />
                </Field>
              </div>
              <div className="md:col-span-1">
                <Field label="Compl.">
                  <Input value={form.complement} onChange={set("complement")} />
                </Field>
              </div>
              <div className="md:col-span-2">
                <Field label="Bairro">
                  <Input required minLength={2} value={form.neighborhood} onChange={set("neighborhood")} />
                </Field>
              </div>
              <div className="md:col-span-2">
                <Field label="Cidade">
                  <Input required minLength={2} value={form.city} onChange={set("city")} />
                </Field>
              </div>
              <div className="md:col-span-1">
                <Field label="UF">
                  <UfInput required minLength={2} value={form.state} onValue={(v) => setForm((f) => ({ ...f, state: v }))} />
                </Field>
              </div>
              <div className="md:col-span-1">
                <Field label="CEP">
                  <CepInput required minLength={9} value={form.zipCode} onValue={(v) => setForm((f) => ({ ...f, zipCode: v }))} onAddress={(a) => setForm((f) => ({ ...f, street: a.street || f.street, neighborhood: a.neighborhood || f.neighborhood, city: a.city || f.city, state: a.state || f.state }))} />
                </Field>
              </div>

              <div className="rounded-md border p-4 md:col-span-6">
                <Button type="button" variant="outline" onClick={locate} disabled={locating}>
                  {locating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MapPin className="mr-2 h-4 w-4" />}
                  Usar minha localização atual
                </Button>
                <span className="ml-3 text-xs text-gray-500">Faça isso estando no seu estabelecimento.</span>
                {geoError && <p className="mt-2 text-sm text-red-600">{geoError}</p>}
                <div className="mt-3 grid gap-4 md:grid-cols-2">
                  <Field label="Latitude">
                    <Input value={form.latitude} onChange={set("latitude")} inputMode="decimal" placeholder="-23.561700" />
                  </Field>
                  <Field label="Longitude">
                    <Input value={form.longitude} onChange={set("longitude")} inputMode="decimal" placeholder="-46.656000" />
                  </Field>
                </div>
                {form.latitude && form.longitude && (
                  <p className="mt-2 flex items-center gap-1 text-sm text-green-700">
                    <CheckCircle className="h-4 w-4" />
                    Localização definida
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <Button type="submit" size="lg" className="w-full" disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Cadastrar meu negócio"}
          </Button>
          <p className="text-center text-sm text-gray-600">
            Já tem conta?{" "}
            <Link href="/auth/login" className="font-medium text-primary hover:underline">
              Entrar
            </Link>{" "}
            · Quer apenas comprar?{" "}
            <Link href="/auth/register" className="font-medium text-primary hover:underline">
              Criar conta de cliente
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
