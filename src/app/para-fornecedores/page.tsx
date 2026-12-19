import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { siteBase } from "@/lib/seo";
import { brl } from "@/lib/orders";
import { MapPin, ShoppingBag, BadgeCheck, Smartphone, Gift, MessageCircle, Store, TrendingUp } from "lucide-react";

export const dynamic = "force-dynamic"; // lê configurações e planos do banco

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  const where = [s.launchNeighborhood, s.launchCity].filter(Boolean).join(", ");
  const title = `Cadastre seu negócio${where ? ` em ${where}` : ""} — teste grátis | ${s.siteName}`;
  const description = `Apareça no mapa para quem está perto de você e receba pedidos pelo celular. Teste grátis por ${s.trialDays} dias, sem cartão.`;
  return { title, description, alternates: { canonical: `${siteBase()}/para-fornecedores` }, openGraph: { title, description, url: `${siteBase()}/para-fornecedores`, type: "website", locale: "pt_BR" } };
}

const STEPS = [
  { icon: Smartphone, t: "1. Cadastre em minutos", d: "Informe os dados do negócio e escolha as categorias. Pode ser pelo celular, com a ajuda do nosso parceiro." },
  { icon: Store, t: "2. Monte sua vitrine", d: "Cadastre produtos ou serviços com foto e preço. Quem procura perto de você já encontra." },
  { icon: ShoppingBag, t: "3. Receba pedidos", d: "O cliente pede pelo celular e você acompanha tudo pelo painel, com aviso em tempo real." },
];
const BENEFITS = [
  { icon: MapPin, t: "Quem está perto encontra você", d: "A busca é por localização: o cliente do bairro vê o seu negócio no mapa." },
  { icon: BadgeCheck, t: "Selo de negócio verificado", d: "Um agente confere o seu endereço e você ganha o selo, que passa confiança." },
  { icon: MessageCircle, t: "Telefone e WhatsApp à mostra", d: "O cliente fala com você direto, mesmo antes de pedir." },
  { icon: TrendingUp, t: "Você enxerga o resultado", d: "Visitas, cliques e pedidos no painel, para saber o que está funcionando." },
];
const FAQ = [
  ["Precisa de cartão para testar?", "Não. O teste é grátis e não pede cartão. No fim, se você não escolher um plano, sua conta continua ativa no plano Gratuito, sem cobrança."],
  ["Quanto custa depois do teste?", "Há um plano Gratuito e planos pagos com mais recursos (mais produtos, pedidos pelo app, campanhas). Veja os valores abaixo."],
  ["Como recebo o pagamento dos pedidos?", "Você combina com o cliente na entrega ou retirada. Quando o pagamento online estiver ativo na plataforma, você poderá receber direto na sua conta."],
  ["Preciso entender de tecnologia?", "Não. Se preferir, o nosso vendedor parceiro cadastra com você, no seu celular, na hora."],
  ["Meus dados ficam seguros?", "Sim. Seu CPF/CNPJ e e-mail não aparecem para os clientes. O cliente vê apenas nome, endereço, telefone e produtos."],
];

export default async function ForProvidersPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const { ref } = await searchParams;
  const [s, plans] = await Promise.all([getSettings(), prisma.plan.findMany({ where: { isActive: true }, orderBy: { order: "asc" } })]);
  const place = [s.launchNeighborhood, s.launchCity].filter(Boolean).join(", ");
  const safeRef = /^[A-Za-z]{1,8}-[A-Za-z0-9]{4}$/.test(ref ?? "") ? (ref as string).toUpperCase() : "";
  const cta = `/auth/register-provider${safeRef ? `?ref=${safeRef}` : ""}`;
  const wa = s.supportPhone.replace(/\D/g, "");

  return (
    <div className="min-h-screen bg-white text-gray-900">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center"><Logo className="h-9 w-auto" /><span className="sr-only">{s.siteName}</span></Link>
          <div className="flex items-center gap-3 text-sm">
            <Link href="/auth/login" className="text-gray-700 hover:underline">Entrar</Link>
            <Link href={cta} className="rounded-lg bg-purple-600 px-4 py-2 font-medium text-white hover:bg-purple-700">Cadastrar meu negócio</Link>
          </div>
        </div>
      </header>

      <section className="bg-gradient-to-b from-purple-50 to-white">
        <div className="mx-auto max-w-5xl px-4 py-14 text-center md:py-20">
          {place && <p className="mb-3 inline-flex items-center gap-1 rounded-full bg-purple-100 px-3 py-1 text-sm font-medium text-purple-800"><MapPin className="h-4 w-4" />{place}</p>}
          <h1 className="text-3xl font-bold leading-tight md:text-5xl">Seu negócio no mapa de quem mora perto de você</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-gray-600">Cadastre produtos ou serviços e receba pedidos pelo celular. {s.trialDays > 0 ? <>Teste grátis por <strong>{s.trialDays} dias</strong>, sem cartão.</> : "Comece grátis."}</p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link href={cta} className="rounded-xl bg-purple-600 px-6 py-3 text-lg font-semibold text-white shadow hover:bg-purple-700">Quero testar grátis</Link>
            {wa.length >= 10 && <a href={`https://wa.me/55${wa.replace(/^55/, "")}`} className="rounded-xl border border-gray-300 px-6 py-3 text-lg font-medium hover:bg-gray-50">Falar no WhatsApp</a>}
          </div>
          {safeRef && <p className="mt-4 text-sm text-orange-700">Você chegou pela indicação de um vendedor parceiro ({safeRef}).</p>}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-12">
        <h2 className="mb-8 text-center text-2xl font-bold">Como funciona</h2>
        <div className="grid gap-6 md:grid-cols-3">
          {STEPS.map(({ icon: Icon, t, d }) => (
            <div key={t} className="rounded-2xl border p-6">
              <Icon className="mb-3 h-8 w-8 text-purple-600" />
              <h3 className="mb-1 font-semibold">{t}</h3>
              <p className="text-sm text-gray-600">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-gray-50">
        <div className="mx-auto max-w-5xl px-4 py-12">
          <h2 className="mb-8 text-center text-2xl font-bold">Por que entrar agora</h2>
          <div className="grid gap-6 md:grid-cols-2">
            {BENEFITS.map(({ icon: Icon, t, d }) => (
              <div key={t} className="flex gap-4 rounded-2xl bg-white p-5 shadow-sm">
                <Icon className="mt-1 h-6 w-6 shrink-0 text-purple-600" />
                <div><h3 className="font-semibold">{t}</h3><p className="text-sm text-gray-600">{d}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-12">
        <h2 className="mb-2 text-center text-2xl font-bold">Planos</h2>
        {s.trialDays > 0 && <p className="mb-8 flex items-center justify-center gap-2 text-center text-gray-600"><Gift className="h-5 w-5 text-purple-600" />Todo negócio novo ganha {s.trialDays} dias com os recursos do plano {plans.find((p) => p.slug === s.trialPlanSlug)?.name ?? "completo"}, grátis.</p>}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((p) => (
            <div key={p.id} className="rounded-2xl border p-5">
              <h3 className="text-lg font-bold">{p.name}</h3>
              <p className="my-2 text-2xl font-bold">{Number(p.price) === 0 ? "Grátis" : <>{brl(Number(p.price))}<span className="text-sm font-normal text-gray-500">/mês</span></>}</p>
              <ul className="space-y-1 text-sm text-gray-700">
                <li>• {p.maxProducts === 0 ? "Produtos ilimitados" : `${p.maxProducts} produtos/serviços`}</li>
                <li>• {p.maxPhotosPerProduct === 0 ? "Fotos ilimitadas" : `${p.maxPhotosPerProduct} foto(s) por produto`}</li>
                <li>• {p.hasEcommerce ? (p.maxOrdersPerMonth > 0 ? `Pedidos pelo app (até ${p.maxOrdersPerMonth}/mês)` : "Pedidos ilimitados pelo app") : "Telefone e WhatsApp no mapa"}</li>
                {p.hasEcommerce && Number(p.commissionPercent) > 0 && <li>• Comissão de {Number(p.commissionPercent).toString().replace(".", ",")}% só em pagamento online</li>}
                {p.maxFeaturedProducts > 0 && <li>• {p.maxFeaturedProducts} produtos em destaque</li>}
                {p.hasCampaigns && <li>• Campanhas de divulgação</li>}
                {p.hasAdvancedReports && <li>• Relatórios avançados</li>}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-gray-50">
        <div className="mx-auto max-w-3xl px-4 py-12">
          <h2 className="mb-6 text-center text-2xl font-bold">Perguntas frequentes</h2>
          <div className="space-y-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className="rounded-xl bg-white p-4 shadow-sm">
                <summary className="cursor-pointer font-medium">{q}</summary>
                <p className="mt-2 text-sm text-gray-600">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="px-4 py-14 text-center">
        <h2 className="text-2xl font-bold">Pronto para aparecer para quem está perto?</h2>
        <Link href={cta} className="mt-6 inline-block rounded-xl bg-purple-600 px-8 py-3 text-lg font-semibold text-white shadow hover:bg-purple-700">Cadastrar meu negócio</Link>
        <p className="mt-3 text-sm text-gray-500">Leva poucos minutos. {s.trialDays > 0 ? "Sem cartão de crédito." : ""}</p>
      </section>

      <footer className="border-t px-4 py-6 text-center text-xs text-gray-500">
        {s.siteName} · {s.supportEmail && <a href={`mailto:${s.supportEmail}`} className="underline">{s.supportEmail}</a>} {s.supportPhone && <>· {s.supportPhone}</>}
      </footer>
    </div>
  );
}
