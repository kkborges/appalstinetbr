"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle, Loader2, AlertTriangle, Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";
import { brl } from "@/lib/orders";
import { useSiteSettings } from "@/lib/use-site-settings";

interface Plan {
  id: string; name: string; slug: string; description: string | null; price: number;
  maxProducts: number; maxPhotosPerProduct: number; maxFeaturedProducts: number; maxCampaignsPerMonth: number;
  maxOrdersPerMonth: number; commissionPercent: number; extraOrderFee: number;
  hasEcommerce: boolean; hasCampaigns: boolean; hasAdvancedReports: boolean; features: { features?: string[] } | null;
}
interface PlanData {
  current: { plan: Plan; status: "TRIAL" | "ACTIVE" | "SUSPENDED" | "FREE"; trialEndsAt: string | null; trialDaysLeft: number | null; nextBillingDate: string; hasStripeCustomer: boolean };
  usage: { products: number; featured: number; campaigns: number; orders: number };
  results: { month: { orders: number; revenue: number; onlineRevenue: number }; sinceStart: { orders: number; revenue: number; onlineRevenue: number }; sinceStartDate: string };
  commissionNow: number;
  plans: Plan[];
  canSubscribe: boolean;
  isOwner: boolean;
}

const lim = (n: number, unit = "") => (n === 0 ? "ilimitado" : `${n}${unit}`);

function PlanContent() {
  const { toast } = useToast();
  const site = useSiteSettings();
  const checkout = useSearchParams().get("checkout");
  const [d, setD] = useState<PlanData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setD(await api<PlanData>("/api/provider/plan"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
    if (checkout === "success") {
      const t = setTimeout(load, 3000); // o webhook do Stripe costuma chegar em instantes
      return () => clearTimeout(t);
    }
  }, [load, checkout]);

  const go = async (path: string, body: unknown, key: string) => {
    setBusy(key);
    try {
      const { url } = await api<{ url: string }>(path, { method: "POST", body });
      window.location.href = url;
    } catch (e) {
      toast({ title: "Não foi possível continuar", description: (e as Error).message, variant: "destructive" });
      setBusy(null);
    }
  };

  if (error) return <div className="p-8 text-red-600">{error}</div>;
  if (!d) return <div className="flex justify-center p-16 text-gray-500"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  const { current, usage, plans } = d;
  const cur = current.plan;
  const contact = [site.supportEmail, site.supportPhone].filter(Boolean).join(" · ");

  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold text-gray-900">Meu plano</h1>
      <p className="mt-1 mb-6 text-gray-600">Veja o que o seu plano inclui e escolha o melhor para o seu negócio.</p>

      {checkout === "success" && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded bg-green-50 p-3 text-sm text-green-800"><CheckCircle className="h-4 w-4" />Pagamento recebido! Em instantes o seu plano é atualizado.</p>
      )}

      <Card className="mb-8">
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Plano {cur.name}</CardTitle>
            {current.status === "TRIAL" && <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-800"><Gift className="h-3 w-3" />Teste grátis</span>}
            {current.status === "SUSPENDED" && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">Pagamento pendente</span>}
          </div>
          <CardDescription>
            {current.status === "TRIAL" && current.trialEndsAt && <>Seu teste termina em <strong>{current.trialDaysLeft} dia(s)</strong> ({new Date(current.trialEndsAt).toLocaleDateString("pt-BR")}). Depois, sua conta passa ao plano Gratuito, sem cobrança.</>}
            {current.status === "ACTIVE" && <>Próxima cobrança em {new Date(current.nextBillingDate).toLocaleDateString("pt-BR")}.</>}
            {current.status === "FREE" && <>Você está no plano Gratuito. Escolha um plano abaixo para liberar mais recursos.</>}
            {current.status === "SUSPENDED" && <>Não conseguimos cobrar a sua assinatura. Atualize a forma de pagamento para não perder os recursos do plano.</>}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 text-sm md:grid-cols-4">
            <div className="rounded-lg bg-gray-50 p-3"><div className="text-gray-600">Produtos/serviços</div><div className="text-lg font-bold">{usage.products} <span className="text-sm font-normal text-gray-500">de {lim(cur.maxProducts)}</span></div></div>
            <div className="rounded-lg bg-gray-50 p-3"><div className="text-gray-600">Em destaque</div><div className="text-lg font-bold">{usage.featured} <span className="text-sm font-normal text-gray-500">de {cur.maxFeaturedProducts}</span></div></div>
            <div className="rounded-lg bg-gray-50 p-3"><div className="text-gray-600">Campanhas no mês</div><div className="text-lg font-bold">{usage.campaigns} <span className="text-sm font-normal text-gray-500">de {cur.hasCampaigns ? lim(cur.maxCampaignsPerMonth) : 0}</span></div></div>
            <div className="rounded-lg bg-gray-50 p-3"><div className="text-gray-600">Pedidos no mês</div><div className="text-lg font-bold">{cur.hasEcommerce ? <>{usage.orders} <span className="text-sm font-normal text-gray-500">de {lim(cur.maxOrdersPerMonth)}</span></> : "Não inclui"}</div>{cur.hasEcommerce && cur.commissionPercent > 0 && <div className="text-xs text-gray-500">Comissão online: {cur.commissionPercent}%</div>}</div>
          </div>
          {cur.hasEcommerce && (
            <div className="rounded-lg border bg-white p-4">
              <h3 className="font-semibold text-gray-900">Seus resultados pelo app</h3>
              <div className="mt-2 grid gap-3 text-sm md:grid-cols-3">
                <div><div className="text-gray-600">Pedidos neste mês</div><div className="text-xl font-bold">{d.results.month.orders}</div></div>
                <div><div className="text-gray-600">Vendido neste mês</div><div className="text-xl font-bold">{brl(d.results.month.revenue)}</div></div>
                <div><div className="text-gray-600">Desde {new Date(d.results.sinceStartDate).toLocaleDateString("pt-BR")}</div><div className="text-xl font-bold">{d.results.sinceStart.orders} pedidos · {brl(d.results.sinceStart.revenue)}</div></div>
              </div>
              {d.commissionNow >= 0 && <p className="mt-2 text-xs text-gray-600">Comissão agora: <strong>{d.commissionNow}%</strong> sobre pagamento online{current.status === "TRIAL" ? " (durante o teste não há mensalidade)" : ""}.</p>}
              {(() => {
                const paid = d.plans.filter((x) => x.price > 0);
                if (paid.length === 0 || d.results.month.orders === 0) return null;
                const cost = (x: Plan) => x.price + (d.results.month.onlineRevenue * x.commissionPercent) / 100;
                const best = paid.reduce((a, b) => (cost(b) < cost(a) ? b : a));
                return (
                  <div className="mt-3 overflow-x-auto">
                    <p className="mb-1 text-xs font-medium text-gray-700">Quanto cada plano custaria com o movimento deste mês (mensalidade + comissão sobre o que foi pago online):</p>
                    <table className="w-full text-sm">
                      <tbody>
                        {paid.map((x) => (
                          <tr key={x.id} className={x.id === best.id ? "font-semibold text-purple-700" : "text-gray-700"}>
                            <td className="py-0.5 pr-3">{x.name}{x.id === best.id ? " (mais barato para você)" : ""}</td>
                            <td className="py-0.5">{brl(cost(x))}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          )}
          {!cur.hasEcommerce && (
            <p className="flex items-start gap-2 rounded bg-amber-50 p-3 text-sm text-amber-900"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />No plano {cur.name}, os clientes veem seu telefone e WhatsApp, mas não conseguem fazer pedido pelo app.</p>
          )}
          {d.isOwner && current.hasStripeCustomer && (
            <Button variant="outline" disabled={busy === "portal"} onClick={() => go("/api/provider/subscription/portal", {}, "portal")}>Gerenciar assinatura (cartão, faturas, cancelar)</Button>
          )}
        </CardContent>
      </Card>

      <h2 className="mb-4 text-xl font-bold text-gray-900">Planos disponíveis</h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((pl) => {
          const isCurrent = pl.id === cur.id;
          return (
            <Card key={pl.id} className={isCurrent ? "border-2 border-purple-500" : ""}>
              <CardHeader>
                <CardTitle className="text-lg">{pl.name}</CardTitle>
                <div className="text-2xl font-bold text-gray-900">{pl.price === 0 ? "Grátis" : <>{brl(pl.price)}<span className="text-sm font-normal text-gray-500">/mês</span></>}</div>
                <CardDescription>{pl.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <ul className="space-y-1 text-gray-700">
                  <li>• {lim(pl.maxProducts)} produtos/serviços</li>
                  <li>• {lim(pl.maxPhotosPerProduct)} foto(s) por produto</li>
                  <li>• {pl.maxFeaturedProducts} em destaque</li>
                  <li>• {pl.hasEcommerce ? `Pedidos pelo app (${lim(pl.maxOrdersPerMonth)}/mês)` : "Sem pedidos pelo app"}</li>
                  {pl.hasEcommerce && pl.commissionPercent > 0 && <li>• Comissão de {pl.commissionPercent}% no pagamento online</li>}
                  <li>• {pl.hasCampaigns ? `Campanhas (${lim(pl.maxCampaignsPerMonth)}/mês)` : "Sem campanhas"}</li>
                  <li>• {pl.hasAdvancedReports ? "Relatórios avançados" : "Relatórios básicos"}</li>
                </ul>
                {isCurrent ? (
                  <p className="font-medium text-purple-700">Seu plano atual</p>
                ) : pl.price > 0 && d.isOwner ? (
                  d.canSubscribe ? (
                    <Button className="w-full" disabled={busy === pl.slug} onClick={() => go("/api/provider/subscription/checkout", { planSlug: pl.slug }, pl.slug)}>
                      {busy === pl.slug && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Assinar {pl.name}
                    </Button>
                  ) : (
                    <p className="text-xs text-gray-500">Para contratar, fale com a plataforma{contact ? `: ${contact}` : "."}</p>
                  )
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export default function PlanPage() {
  return (
    <Suspense fallback={null}>
      <PlanContent />
    </Suspense>
  );
}
