"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import Link from "next/link";
import { Copy, Download, Loader2, Printer, Share2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import { api } from "@/lib/api-client";
import { brl } from "@/lib/orders";

interface Overview {
  code: string;
  link: string;
  isActive: boolean;
  terms: { percent: number; months: number; bounty: number; minProducts: number };
  stats: { visits: number; registered: number; activated: number; paying: number; pending: number; approved: number; paid: number };
  providers: { id: string; name: string; neighborhood: string; city: string; state: string; phone: string; isVerified: boolean; createdAt: string; products: number; plan: { name: string; status: string; endDate: string | null } | null }[];
  commissions: { id: string; type: "ACTIVATION" | "SUBSCRIPTION"; status: "PENDING" | "APPROVED" | "PAID" | "CANCELLED"; amount: number; createdAt: string; paidAt: string | null; provider: string; note: string | null }[];
}
const STATUS = { PENDING: ["Em análise", "bg-yellow-100 text-yellow-800"], APPROVED: ["A pagar", "bg-blue-100 text-blue-800"], PAID: ["Pago", "bg-green-100 text-green-800"], CANCELLED: ["Cancelada", "bg-gray-200 text-gray-700"] } as const;
const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export default function SellerDashboard() {
  const { toast } = useToast();
  const [d, setD] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [qr, setQr] = useState("");

  const load = useCallback(async () => {
    try {
      const o = await api<Overview>("/api/seller/overview");
      setD(o);
      setQr(await QRCode.toDataURL(o.link, { width: 640, margin: 2 }));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (error) return <p className="text-red-600">{error}</p>;
  if (!d) return <div className="flex justify-center p-16 text-gray-500"><Loader2 className="h-6 w-6 animate-spin" /></div>;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(d.link);
      toast({ title: "Link copiado" });
    } catch {
      toast({ title: "Copie manualmente", description: d.link });
    }
  };
  const share = async () => {
    const text = `Cadastre seu negócio no marketplace e teste grátis: ${d.link}`;
    if (navigator.share) await navigator.share({ text, url: d.link }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };
  const s = d.stats;

  return (
    <div className="space-y-6">
      {!d.isActive && <p className="rounded bg-red-50 p-3 text-sm text-red-800">Seu cadastro de vendedor está desativado. Fale com a plataforma.</p>}

      <Card>
        <CardHeader>
          <CardTitle>Seu link de indicação</CardTitle>
          <CardDescription>Todo fornecedor que se cadastrar por este link ou QR (em até 30 dias) fica ligado a você. Código: <strong>{d.code}</strong></CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-[1fr_auto]">
          <div className="space-y-3">
            <p className="break-all rounded bg-gray-100 p-3 text-sm select-all">{d.link}</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={copy}><Copy className="mr-2 h-4 w-4" />Copiar link</Button>
              <Button variant="outline" onClick={share}><Share2 className="mr-2 h-4 w-4" />Compartilhar</Button>
              <Link href="/seller/panfleto"><Button variant="outline"><Printer className="mr-2 h-4 w-4" />Panfleto para imprimir</Button></Link>
              <Link href="/seller/cartao"><Button variant="outline"><Printer className="mr-2 h-4 w-4" />Cartão de visita</Button></Link>
              <Link href="/seller/folder"><Button variant="outline"><Printer className="mr-2 h-4 w-4" />Folder</Button></Link>
              <a href={d.link} target="_blank" rel="noopener noreferrer"><Button variant="outline"><UserPlus className="mr-2 h-4 w-4" />Cadastrar com o dono agora</Button></a>
            </div>
            <p className="text-xs text-gray-600">“Cadastrar com o dono agora”: abra no seu celular, entregue ao dono do negócio e ajude a preencher. O cadastro fica ligado a você.</p>
            <div className="rounded bg-orange-50 p-3 text-sm text-orange-900">
              <p className="font-semibold">Como você ganha</p>
              <ul className="mt-1 list-disc pl-5">
                {d.terms.bounty > 0 && <li><strong>{brl(d.terms.bounty)}</strong> quando o fornecedor ficar ativo (cadastrar {d.terms.minProducts} produtos/serviços).</li>}
                {d.terms.percent > 0 && d.terms.months > 0 && <li><strong>{d.terms.percent}%</strong> de cada mensalidade paga nos primeiros <strong>{d.terms.months} meses</strong>.</li>}
              </ul>
              <p className="mt-1 text-xs">Os valores passam por conferência antes de serem pagos.</p>
            </div>
          </div>
          {qr && (
            <div className="text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt={`QR code do seu link ${d.code}`} className="mx-auto h-44 w-44 rounded border" />
              <a href={qr} download={`qr-${d.code}.png`} className="mt-2 inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"><Download className="h-4 w-4" />Baixar QR</a>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Aberturas do link", s.visits], ["Cadastrados", s.registered], ["Ativados", s.activated], ["Pagando", s.paying]].map(([k, v]) => (
          <Card key={String(k)}><CardContent className="p-4"><div className="text-sm text-gray-600">{k}</div><div className="text-2xl font-bold">{v}</div></CardContent></Card>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[["Em análise", s.pending, "text-yellow-700"], ["A pagar", s.approved, "text-blue-700"], ["Recebido", s.paid, "text-green-700"]].map(([k, v, c]) => (
          <Card key={String(k)}><CardContent className="p-4"><div className="text-sm text-gray-600">{k}</div><div className={`text-xl font-bold ${c}`}>{brl(Number(v))}</div></CardContent></Card>
        ))}
      </div>

      <Card>
        <CardHeader><CardTitle>Meus fornecedores ({d.providers.length})</CardTitle></CardHeader>
        <CardContent>
          {d.providers.length === 0 ? (
            <p className="py-6 text-center text-gray-500">Nenhum cadastro ainda. Compartilhe o seu link!</p>
          ) : (
            <ul className="divide-y">
              {d.providers.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <p className="font-medium text-gray-900">{p.name}</p>
                    <p className="text-xs text-gray-500">{p.neighborhood}, {p.city}/{p.state} · {p.phone} · cadastrado em {day(p.createdAt)}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full bg-gray-100 px-2 py-0.5">{p.products} produto(s){p.products < d.terms.minProducts ? ` — faltam ${d.terms.minProducts - p.products} para ativar` : " ✓"}</span>
                    {p.plan && <span className="rounded-full bg-purple-100 px-2 py-0.5 text-purple-800">{p.plan.name}{p.plan.status === "TRIAL" && p.plan.endDate ? ` (teste até ${day(p.plan.endDate)})` : ""}</span>}
                    {p.isVerified && <span className="rounded-full bg-green-100 px-2 py-0.5 text-green-800">Verificado</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Minhas comissões</CardTitle></CardHeader>
        <CardContent>
          {d.commissions.length === 0 ? (
            <p className="py-6 text-center text-gray-500">As comissões aparecem aqui quando seus fornecedores ficarem ativos e começarem a pagar.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-gray-700"><th className="py-2 pr-3">Data</th><th className="pr-3">Fornecedor</th><th className="pr-3">Tipo</th><th className="pr-3">Valor</th><th>Situação</th></tr></thead>
                <tbody>
                  {d.commissions.map((c) => (
                    <tr key={c.id} className="border-b last:border-0">
                      <td className="py-2 pr-3">{day(c.createdAt)}</td>
                      <td className="pr-3">{c.provider}</td>
                      <td className="pr-3">{c.type === "ACTIVATION" ? "Ativação" : "Mensalidade"}</td>
                      <td className="pr-3 font-medium">{brl(c.amount)}</td>
                      <td><span className={`rounded-full px-2 py-0.5 text-xs ${STATUS[c.status][1]}`}>{STATUS[c.status][0]}{c.status === "PAID" && c.paidAt ? ` em ${day(c.paidAt)}` : ""}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
