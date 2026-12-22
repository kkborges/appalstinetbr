"use client";

import { useEffect, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { api } from "@/lib/api-client";
import { PrintBar, PrintRoot, useQr } from "@/components/print-sheet";
import { useSiteSettings } from "@/lib/use-site-settings";

const PANEL = "flex flex-col justify-between overflow-hidden p-[9mm]";

export default function FolderPage() {
  const site = useSiteSettings() as { trialDays?: number; launchCity?: string; launchNeighborhood?: string };
  const [d, setD] = useState<{ code: string; link: string } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api<{ code: string; link: string }>("/api/seller/overview").then(setD).catch((e) => setError(e.message)); }, []);
  const qr = useQr(d?.link ?? null);
  if (error) return <p className="text-red-600">{error}</p>;
  if (!d) return <p className="text-gray-500">Carregando…</p>;
  const place = [site.launchNeighborhood, site.launchCity].filter(Boolean).join(", ");
  const trial = site.trialDays ?? 0;
  const sheet = (children: React.ReactNode[], label: string) => (
    <div className="mx-auto mb-6 flex w-fit print:mb-0 [&:not(:last-child)]:print:break-after-page" aria-label={label}>
      {children.map((c, i) => <div key={i} style={{ width: "99mm", height: "210mm", borderRight: i < 2 ? "0.2mm dashed #cbd5e1" : "none" }} className="bg-white">{c}</div>)}
    </div>
  );
  // Frente (face externa): [aba interna dobrada | verso | capa]
  const aba = (
    <div className={`${PANEL} h-full bg-[#222E42] text-white`}>
      <div>
        <h3 className="text-[18pt] font-extrabold leading-tight">Como funciona</h3>
        <ol className="mt-[6mm] space-y-[5mm] text-[11pt]">
          <li><strong className="text-[#EC2354]">1.</strong> Escaneie o QR code e crie sua conta</li>
          <li><strong className="text-[#EC2354]">2.</strong> Monte sua vitrine com fotos e preços</li>
          <li><strong className="text-[#EC2354]">3.</strong> Receba pedidos pelo celular</li>
        </ol>
      </div>
      <p className="text-[9pt] text-white/70">Código do vendedor: {d.code}</p>
    </div>
  );
  const verso = (
    <div className={`${PANEL} h-full`}>
      <div>
        <h3 className="text-[18pt] font-extrabold leading-tight text-[#222E42]">Cadastre em 3 minutos</h3>
        <p className="mt-[4mm] text-[11pt] text-gray-700">Aponte a câmera do celular para o QR code. Quem se cadastra por ele fica ligado a mim, seu consultor parceiro.</p>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {qr && <img src={qr} alt="QR" className="mx-auto h-[62mm] w-[62mm]" />}
      <div className="text-center">
        <Logo hq className="mx-auto h-[14mm] w-auto" />
        <p className="mt-[2mm] text-[9pt] text-gray-500">Código: <strong>{d.code}</strong></p>
      </div>
    </div>
  );
  const capa = (
    <div className={`${PANEL} h-full bg-[#222E42] text-white`}>
      <Logo hq reverse className="h-[18mm] w-auto self-start" />
      <div>
        {place && <p className="text-[10pt] font-semibold uppercase tracking-wide text-[#EC2354]">{place}</p>}
        <h2 className="mt-[3mm] text-[28pt] font-extrabold leading-[1.05]">Seu negócio no mapa de quem mora perto de você</h2>
        {trial > 0 && <p className="mt-[6mm] inline-block rounded bg-[#EC2354] px-[3mm] py-[1.5mm] text-[11pt] font-bold">Teste grátis por {trial} dias</p>}
      </div>
      <p className="text-[9pt] text-white/70">marketplace.soservices.com.br</p>
    </div>
  );
  const beneficios = (t: string, itens: string[]) => (
    <div className={`${PANEL} h-full !justify-start`}>
      <h3 className="text-[18pt] font-extrabold leading-tight text-[#222E42]">{t}</h3>
      <ul className="mt-[8mm] space-y-[5mm] text-[12pt] text-gray-800">{itens.map((x) => <li key={x} className="flex gap-[3mm]"><span className="text-[#EC2354]">●</span>{x}</li>)}</ul>
    </div>
  );
  const planos = (
    <div className={`${PANEL} h-full !justify-start`}>
      <h3 className="text-[18pt] font-extrabold leading-tight text-[#222E42]">Planos</h3>
      <ul className="mt-[8mm] space-y-[5mm] text-[12pt] text-gray-800">
        <li><strong>Gratuito</strong> – comece sem pagar</li>
        <li><strong>Básico</strong> – vitrine completa</li>
        <li><strong>Profissional</strong> – pedidos e pagamento online</li>
        <li><strong>Premium</strong> – destaque e mais alcance</li>
      </ul>
      <p className="mt-auto text-[9pt] text-gray-500">Detalhes e preços no cadastro.</p>
    </div>
  );
  return (
    <div>
      <div className="print:hidden">
        <h1 className="text-2xl font-bold text-gray-900">Folder em 3 dobras</h1>
        <p className="mb-4 mt-1 text-gray-600">Folha A4 paisagem, frente e verso (3 painéis de 99×210 mm). Imprima a página 1, vire a folha pela borda curta e imprima a página 2, ou envie o PDF para a gráfica. Dobre em Z/carta.</p>
        <PrintBar qr={qr} fileName={`qr-${d.code}.png`} />
      </div>
      <PrintRoot page="A4 landscape">
      {sheet([aba, verso, capa], "Face externa")}
      {sheet([beneficios("Por que estar aqui?", ["Clientes do seu bairro encontram você no mapa", "Pedidos e avisos direto no celular", "Selo de negócio verificado", "Vitrine com fotos, preços e avaliações"]), beneficios("Para quem é", ["Mercados e padarias", "Salões e barbearias", "Oficinas e serviços", "Restaurantes e lanchonetes"]), planos], "Face interna")}
      </PrintRoot>
    </div>
  );
}
