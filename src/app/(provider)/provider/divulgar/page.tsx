"use client";

import { Logo } from "@/components/brand/logo";
import { useEffect, useState } from "react";
import { Copy, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";
import { PrintBar, PrintRoot, useQr } from "@/components/print-sheet";

export default function DivulgarPage() {
  const { toast } = useToast();
  const [info, setInfo] = useState<{ id: string; name: string; neighborhood: string; city: string; phone: string } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ provider: { id: string; tradeName: string | null; legalName: string; neighborhood: string; city: string; phone: string } }>("/api/provider/me")
      .then((d) => setInfo({ id: d.provider.id, name: d.provider.tradeName || d.provider.legalName, neighborhood: d.provider.neighborhood, city: d.provider.city, phone: d.provider.phone }))
      .catch((e) => setError(e.message));
  }, []);
  const link = info ? `${window.location.origin}/marketplace/provider/${info.id}` : null;
  const qr = useQr(link);

  if (error) return <p className="p-8 text-red-600">{error}</p>;
  if (!info || !link) return <p className="p-8 text-gray-500">Carregando…</p>;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast({ title: "Link copiado" });
    } catch {
      toast({ title: "Copie manualmente", description: link });
    }
  };
  const share = async () => {
    const text = `Peça com a gente pelo celular: ${link}`;
    if (navigator.share) await navigator.share({ text, url: link }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };

  return (
    <div className="p-8">
      <div className="print:hidden">
        <h1 className="text-3xl font-bold text-gray-900">Divulgar meu negócio</h1>
        <p className="mt-1 mb-6 text-gray-600">Imprima o cartaz com o QR code para colar na porta ou no balcão, e compartilhe o link no seu WhatsApp e Instagram.</p>
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <span className="break-all rounded bg-gray-100 px-3 py-2 text-sm select-all">{link}</span>
          <Button variant="outline" onClick={copy}><Copy className="mr-2 h-4 w-4" />Copiar</Button>
          <Button variant="outline" onClick={share}><Share2 className="mr-2 h-4 w-4" />Compartilhar</Button>
        </div>
        <PrintBar qr={qr} fileName={`qr-${info.name.replace(/\W+/g, "-").toLowerCase()}.png`} />
      </div>

      {/* Cartaz A4 */}
      <PrintRoot page="A4 portrait">
      <div className="mx-auto flex aspect-[210/297] w-full max-w-[560px] flex-col items-center justify-between rounded-xl border-4 border-purple-600 bg-white p-8 text-center print:m-0 print:aspect-auto print:h-[297mm] print:w-[210mm] print:max-w-none print:rounded-none print:border-[3mm] print:p-[16mm]">
        <div>
          <Logo hq className="mx-auto mb-4 h-14 w-auto print:h-[32mm]" />
          <p className="text-sm font-semibold uppercase tracking-wide text-purple-700">Agora também pelo celular</p>
          <h2 className="mt-2 text-4xl font-extrabold leading-tight text-gray-900 print:text-6xl">{info.name}</h2>
          <p className="mt-2 text-gray-600 print:text-xl">{info.neighborhood} · {info.city}</p>
        </div>
        {qr && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt="QR code do meu negócio" className="my-4 aspect-square w-3/4 max-w-[380px] print:w-[125mm] print:max-w-none" />
        )}
        <div>
          <p className="text-2xl font-bold text-gray-900 print:text-4xl">Aponte a câmera e peça!</p>
          <p className="mt-1 text-gray-600 print:text-xl">Veja nossos produtos e faça seu pedido</p>
          <p className="mt-3 break-all text-xs text-gray-400 print:text-sm">{link}</p>
        </div>
      </div>
      </PrintRoot>
    </div>
  );
}
