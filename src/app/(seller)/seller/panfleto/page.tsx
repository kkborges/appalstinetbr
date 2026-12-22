"use client";

import { Logo } from "@/components/brand/logo";
import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { PrintBar, PrintRoot, useQr } from "@/components/print-sheet";
import { useSiteSettings } from "@/lib/use-site-settings";

export default function FlyerPage() {
  const site = useSiteSettings() as { siteName: string; trialDays?: number; launchCity?: string; launchNeighborhood?: string; supportPhone?: string };
  const [d, setD] = useState<{ code: string; link: string } | null>(null);
  const [error, setError] = useState("");
  const [layout, setLayout] = useState<"a5" | "duplo">("duplo");
  useEffect(() => {
    api<{ code: string; link: string }>("/api/seller/overview").then(setD).catch((e) => setError(e.message));
  }, []);
  const qr = useQr(d?.link ?? null);
  if (error) return <p className="text-red-600">{error}</p>;
  if (!d) return <p className="text-gray-500">Carregando…</p>;
  const place = [site.launchNeighborhood, site.launchCity].filter(Boolean).join(", ");
  const trial = site.trialDays ?? 0;

  const flyer = (key: number) => (
    <div key={key} className="flex aspect-[148/210] w-full max-w-[520px] flex-col justify-between rounded-xl border-4 border-purple-600 bg-white p-7 print:m-0 print:aspect-auto print:h-[210mm] print:w-[148mm] print:max-w-none print:rounded-none print:border-[2.5mm] print:p-[11mm]">
      <div>
        <Logo hq className="mb-3 h-12 w-auto print:mb-[5mm] print:h-[22mm]" />
        {place && <p className="text-sm font-semibold uppercase tracking-wide text-purple-700 print:text-[11pt]">{place}</p>}
        <h2 className="mt-1 text-3xl font-extrabold leading-tight text-gray-900 print:mt-[2mm] print:text-[27pt] print:leading-[1.08]">Seu negócio no mapa de quem mora perto de você</h2>
        <ul className="mt-4 space-y-1.5 text-gray-700 print:mt-[6mm] print:space-y-[3mm] print:text-[13pt]">
          <li>✔ Apareça para clientes do bairro</li>
          <li>✔ Receba pedidos pelo celular</li>
          <li>✔ Selo de negócio verificado</li>
          {trial > 0 && <li className="font-semibold text-purple-700">🎁 Teste grátis por {trial} dias, sem cartão</li>}
        </ul>
      </div>
      <div className="flex items-end justify-between gap-4 print:gap-[4mm]">
        <div className="text-sm text-gray-700 print:text-[11pt]">
          <p className="font-bold text-gray-900">Cadastre em 3 minutos</p>
          <p>Aponte a câmera para o QR code</p>
          <p className="mt-2 text-xs text-gray-500 print:text-[9pt]">Código do vendedor: <strong>{d.code}</strong></p>
        </div>
        {qr && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt={`QR code ${d.code}`} className="h-40 w-40 shrink-0 print:h-[48mm] print:w-[48mm]" />
        )}
      </div>
    </div>
  );

  return (
    <div>
      <div className="print:hidden">
        <h1 className="text-2xl font-bold text-gray-900">Panfleto para imprimir</h1>
        <p className="mb-3 mt-1 text-gray-600">Já vem com o seu QR code: quem se cadastrar por ele fica ligado a você. Escolha o formato, imprima e, se for para a gráfica, salve em PDF. Na janela de impressão, deixe “Margens: nenhuma” e “Escala: 100%”.</p>
        <div className="mb-3 flex gap-2 text-sm">
          <button onClick={() => setLayout("duplo")} className={`rounded border px-3 py-1.5 ${layout === "duplo" ? "border-purple-600 bg-purple-50 font-semibold text-purple-700" : "text-gray-700"}`}>2 panfletos A5 numa folha A4 (corte ao meio)</button>
          <button onClick={() => setLayout("a5")} className={`rounded border px-3 py-1.5 ${layout === "a5" ? "border-purple-600 bg-purple-50 font-semibold text-purple-700" : "text-gray-700"}`}>1 panfleto A5 por folha</button>
        </div>
        <PrintBar qr={qr} fileName={`qr-${d.code}.png`} />
      </div>
      <PrintRoot page={layout === "duplo" ? "A4 landscape" : "A5 portrait"}>
        {layout === "duplo" ? (
          <div className="flex flex-wrap justify-center gap-4 print:flex-nowrap print:gap-0">
            {flyer(1)}
            <div className="hidden print:block print:w-[1mm] print:self-stretch print:border-l print:border-dashed print:border-gray-300" />
            {flyer(2)}
          </div>
        ) : (
          flyer(1)
        )}
      </PrintRoot>
    </div>
  );
}
