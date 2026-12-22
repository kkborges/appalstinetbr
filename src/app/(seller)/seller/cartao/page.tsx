"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Logo } from "@/components/brand/logo";
import { api } from "@/lib/api-client";
import { PrintBar, PrintRoot, useQr } from "@/components/print-sheet";
import { useSiteSettings } from "@/lib/use-site-settings";

export default function CardPage() {
  const { data: session } = useSession();
  const site = useSiteSettings() as { launchCity?: string };
  const [d, setD] = useState<{ code: string; link: string } | null>(null);
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { api<{ code: string; link: string }>("/api/seller/overview").then(setD).catch((e) => setError(e.message)); }, []);
  const qr = useQr(d?.link ?? null, 400);
  if (error) return <p className="text-red-600">{error}</p>;
  if (!d) return <p className="text-gray-500">Carregando…</p>;
  const name = session?.user?.name || "Vendedor parceiro";
  const card = (i: number) => (
    <div key={i} className="flex overflow-hidden bg-white" style={{ width: "90mm", height: "50mm", border: "0.2mm dashed #cbd5e1" }}>
      <div className="flex flex-1 flex-col justify-between p-[4mm]">
        <Logo hq className="h-[9mm] w-auto self-start" />
        <div>
          <p className="text-[11pt] font-bold leading-tight text-[#222E42]">{name}</p>
          <p className="text-[7.5pt] text-gray-600">Consultor(a) SOServices Marketplace</p>
          {phone && <p className="mt-[1mm] text-[8.5pt] font-semibold text-[#EC2354]">{phone}</p>}
          <p className="text-[6.5pt] text-gray-500">Código: {d.code}</p>
        </div>
      </div>
      <div className="flex w-[30mm] flex-col items-center justify-center bg-[#222E42] p-[2mm] text-center text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {qr && <img src={qr} alt="QR" className="h-[24mm] w-[24mm] rounded-sm bg-white p-[1mm]" />}
        <p className="mt-[1mm] text-[7pt] leading-tight">Cadastre seu negócio{site.launchCity ? ` em ${site.launchCity}` : ""}</p>
      </div>
    </div>
  );
  return (
    <div>
      <div className="print:hidden">
        <h1 className="text-2xl font-bold text-gray-900">Cartão de visita</h1>
        <p className="mb-3 mt-1 text-gray-600">Folha A4 com 10 cartões de 90×50 mm e o seu QR code. Imprima em papel couchê 250–300 g e corte nas linhas tracejadas (ou salve em PDF para a gráfica).</p>
        <label className="mb-3 block text-sm">Seu WhatsApp (opcional, aparece no cartão)
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(41) 99999-9999" className="mt-1 block w-64 rounded border px-3 py-2" />
        </label>
        <PrintBar qr={qr} fileName={`qr-${d.code}.png`} />
      </div>
      <PrintRoot page="A4 portrait">
        <div className="mx-auto grid w-fit grid-cols-2 gap-0 print:ml-[15mm] print:mt-[23mm]">{Array.from({ length: 10 }, (_, i) => card(i))}</div>
      </PrintRoot>
    </div>
  );
}
