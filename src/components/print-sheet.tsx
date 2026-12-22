"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** QR code como imagem (data URL). */
export function useQr(text: string | null, width = 900) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (!text) return;
    QRCode.toDataURL(text, { width, margin: 2, errorCorrectionLevel: "M" }).then(setSrc).catch(() => setSrc(""));
  }, [text, width]);
  return src;
}

/** Barra de ações (some na impressão). */
export function PrintBar({ qr, fileName }: { qr: string; fileName: string }) {
  return (
    <div className="mb-4 flex flex-wrap gap-2 print:hidden">
      <Button onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Imprimir / salvar em PDF</Button>
      {qr && <a href={qr} download={fileName}><Button variant="outline"><Download className="mr-2 h-4 w-4" />Baixar só o QR</Button></a>}
    </div>
  );
}

/**
 * Área impressa. Na impressão só ela aparece (o resto do painel some), sem margens do navegador, com o tamanho de papel
 * pedido e com as cores de fundo ligadas (sem isso o navegador imprime os fundos coloridos em branco).
 */
export function PrintRoot({ page, children }: { page: string; children: React.ReactNode }) {
  return (
    <>
      <style>{`@media print{@page{size:${page};margin:0}}`}</style>
      <div className="print-root">{children}</div>
    </>
  );
}
