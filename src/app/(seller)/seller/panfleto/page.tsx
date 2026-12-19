"use client";

import { Logo } from "@/components/brand/logo";
import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { PrintBar, useQr } from "@/components/print-sheet";
import { useSiteSettings } from "@/lib/use-site-settings";

export default function FlyerPage() {
  const site = useSiteSettings() as { siteName: string; trialDays?: number; launchCity?: string; launchNeighborhood?: string; supportPhone?: string };
  const [d, setD] = useState<{ code: string; link: string } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ code: string; link: string }>("/api/seller/overview").then(setD).catch((e) => setError(e.message));
  }, []);
  const qr = useQr(d?.link ?? null);
  if (error) return <p className="text-red-600">{error}</p>;
  if (!d) return <p className="text-gray-500">Carregando…</p>;
  const place = [site.launchNeighborhood, site.launchCity].filter(Boolean).join(", ");
  const trial = site.trialDays ?? 0;

  return (
    <div>
      <div className="print:hidden">
        <h1 className="text-2xl font-bold text-gray-900">Panfleto para imprimir</h1>
        <p className="mb-4 mt-1 text-gray-600">Já vem com o seu QR code: quem se cadastrar por ele fica ligado a você. Imprima em A5 ou A4 (ou salve em PDF para a gráfica). Dica: peça 2 por folha A4.</p>
        <PrintBar qr={qr} fileName={`qr-${d.code}.png`} />
      </div>
      <div className="mx-auto flex aspect-[148/210] w-full max-w-[520px] flex-col justify-between rounded-xl border-4 border-purple-600 bg-white p-7 print:max-w-none print:border-0 print:p-10">
        <div>
          <Logo className="mb-3 h-12 w-auto print:h-20" />
          {place && <p className="text-sm font-semibold uppercase tracking-wide text-purple-700 print:text-lg">{place}</p>}
          <h2 className="mt-1 text-3xl font-extrabold leading-tight text-gray-900 print:text-5xl">Seu negócio no mapa de quem mora perto de você</h2>
          <ul className="mt-4 space-y-1.5 text-gray-700 print:text-2xl print:space-y-3">
            <li>✔ Apareça para clientes do bairro</li>
            <li>✔ Receba pedidos pelo celular</li>
            <li>✔ Selo de negócio verificado</li>
            {trial > 0 && <li className="font-semibold text-purple-700">🎁 Teste grátis por {trial} dias, sem cartão</li>}
          </ul>
        </div>
        <div className="flex items-end justify-between gap-4">
          <div className="text-sm text-gray-700 print:text-xl">
            <p className="font-bold text-gray-900">Cadastre em 3 minutos</p>
            <p>Aponte a câmera para o QR code</p>
            <p className="mt-2 text-xs text-gray-500 print:text-base">Código do vendedor: <strong>{d.code}</strong></p>
          </div>
          {qr && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt={`QR code ${d.code}`} className="h-40 w-40 shrink-0 print:h-64 print:w-64" />
          )}
        </div>
      </div>
    </div>
  );
}
